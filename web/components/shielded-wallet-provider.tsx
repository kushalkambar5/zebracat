"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Hex } from "viem";
import { useConnection, useSignMessage } from "wagmi";
import { buildActivityTransactions, type ActivityTransaction } from "@/lib/activity";
import { deriveKeysFromSignature, RECOVERY_MESSAGE, type ZebracatKeySet } from "@/lib/keys";
import { PoseidonMerkleTree } from "@/lib/merkle";
import { getShieldedBalance, type ShieldedNoteRecord } from "@/lib/notes";
import {
  createViemSyncAdapter,
  syncPoolState,
  type RawTransactLog,
  type SyncProgress,
} from "@/lib/sync";
import {
  createKeySessionController,
  loadMerkleState,
  loadOwnerVault,
  saveMerkleState,
  saveOwnerVault,
  wipeAllVaultData,
} from "@/lib/vault";
import {
  createAevumPublicClient,
  isPoolConfigured,
  qdayAevum,
  SHIELDED_POOL_ADDRESS,
  SHIELDED_POOL_DEPLOY_BLOCK,
  TUSD8_ASSET_ID,
} from "@/lib/wagmi";

export interface ShieldedWalletContextValue {
  keys: ZebracatKeySet | null;
  notes: ShieldedNoteRecord[];
  transactions: ActivityTransaction[];
  tree: PoseidonMerkleTree;
  spentNullifiers: bigint[];
  shieldedBalance: bigint;
  lastSyncedBlock: bigint | null;
  rootParityOk: boolean;
  rejectedMalformed: number;
  isUnlocking: boolean;
  isSyncing: boolean;
  syncProgress: SyncProgress | null;
  error: string | null;
  poolConfigured: boolean;
  unlockWithWallet: () => Promise<ZebracatKeySet | null>;
  syncNow: (overrideKeys?: ZebracatKeySet) => Promise<void>;
  lockIdentity: () => void;
  wipeLocalCache: () => Promise<void>;
  restoreFromBackupSession: (keys: ZebracatKeySet, notes: ShieldedNoteRecord[], spentNullifiers: bigint[]) => Promise<void>;
}

const ShieldedWalletContext = createContext<ShieldedWalletContextValue | null>(null);

export function ShieldedWalletProvider({ children }: { children: ReactNode }) {
  const { address, isConnected } = useConnection();
  const { mutateAsync: signMessageAsync } = useSignMessage();
  const sessionRef = useRef(createKeySessionController());

  const [keys, setKeys] = useState<ZebracatKeySet | null>(null);
  const [notes, setNotes] = useState<ShieldedNoteRecord[]>([]);
  const [transactLogs, setTransactLogs] = useState<RawTransactLog[]>([]);
  const [nullifierTxMap, setNullifierTxMap] = useState<Record<string, string>>({});
  const [tree, setTree] = useState<PoseidonMerkleTree>(() => new PoseidonMerkleTree());
  const [spentNullifiers, setSpentNullifiers] = useState<bigint[]>([]);
  const [lastSyncedBlock, setLastSyncedBlock] = useState<bigint | null>(null);
  const [rootParityOk, setRootParityOk] = useState<boolean>(true);
  const [rejectedMalformed, setRejectedMalformed] = useState<number>(0);
  const [isUnlocking, setIsUnlocking] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncProgress, setSyncProgress] = useState<SyncProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  const poolConfigured = isPoolConfigured();
  const chainId = BigInt(qdayAevum.id);

  const resetReactSessionState = useCallback(() => {
    setKeys(null);
    setNotes([]);
    setTransactLogs([]);
    setNullifierTxMap({});
    setTree(new PoseidonMerkleTree());
    setSpentNullifiers([]);
    setLastSyncedBlock(null);
    setRootParityOk(true);
    setRejectedMalformed(0);
    setSyncProgress(null);
    setError(null);
  }, []);

  // Immediately clear and zero in-memory derived keys on MetaMask accountsChanged or disconnect
  useEffect(() => {
    const prevAccount = sessionRef.current.getActiveAccount();
    const nextAccount = isConnected && address ? address.toLowerCase() : null;
    if (prevAccount !== null && prevAccount !== nextAccount) {
      sessionRef.current.onAccountsChanged(nextAccount ? [nextAccount] : []);
      queueMicrotask(() => {
        resetReactSessionState();
      });
    }
  }, [address, isConnected, resetReactSessionState]);

  const syncNow = useCallback(
    async (overrideKeys?: ZebracatKeySet) => {
      const activeKeys = overrideKeys ?? sessionRef.current.getKeys();
      if (!activeKeys) return;
      if (!poolConfigured) {
        setError("ShieldedPool contract address is not configured yet in environment variables.");
        return;
      }

      setIsSyncing(true);
      setError(null);
      try {
        const publicClient = createAevumPublicClient();
        const adapter = createViemSyncAdapter(publicClient, SHIELDED_POOL_ADDRESS);
        const cachedMerkle = await loadMerkleState(chainId, SHIELDED_POOL_ADDRESS);
        const cachedVault = await loadOwnerVault({
          chainId,
          poolAddress: SHIELDED_POOL_ADDRESS,
          ownerPubKey: activeKeys.ownerPubKey,
          backupEncKey: activeKeys.backupEncKey,
        }).catch(() => null);

        const result = await syncPoolState({
          adapter,
          keys: activeKeys,
          chainId,
          poolAddress: SHIELDED_POOL_ADDRESS,
          assetId: TUSD8_ASSET_ID,
          deployBlock: SHIELDED_POOL_DEPLOY_BLOCK,
          cachedLeaves: cachedMerkle?.leaves,
          cachedNotes: cachedVault?.notes,
          cachedSpentNullifiers: cachedVault?.spentNullifiers,
          cachedTransactLogs: cachedVault?.transactLogs,
          cachedNullifierTxMap: cachedVault?.nullifierTxMap,
          lastSyncedBlock: cachedMerkle?.lastSyncedBlock,
          onProgress: (prog) => setSyncProgress(prog),
        });

        setTree(result.tree);
        setNotes(result.notes);
        setTransactLogs(result.transactLogs);
        setNullifierTxMap(result.nullifierTxMap);
        setSpentNullifiers(result.spentNullifiers);
        setLastSyncedBlock(result.lastSyncedBlock);
        setRootParityOk(result.rootParityOk);
        setRejectedMalformed(result.rejectedMalformed);

        await saveMerkleState({
          chainId,
          poolAddress: SHIELDED_POOL_ADDRESS,
          leaves: result.tree.leaves,
          lastSyncedBlock: result.lastSyncedBlock,
        });
        await saveOwnerVault({
          chainId,
          poolAddress: SHIELDED_POOL_ADDRESS,
          ownerPubKey: activeKeys.ownerPubKey,
          backupEncKey: activeKeys.backupEncKey,
          payload: {
            notes: result.notes,
            spentNullifiers: result.spentNullifiers,
            transactLogs: result.transactLogs,
            nullifierTxMap: result.nullifierTxMap,
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to sync ShieldedPool logs.";
        setError(msg);
      } finally {
        setIsSyncing(false);
        setSyncProgress(null);
      }
    },
    [chainId, poolConfigured]
  );

  const unlockWithWallet = useCallback(async (): Promise<ZebracatKeySet | null> => {
    if (!isConnected || !address) {
      setError("Connect your EVM wallet first.");
      return null;
    }
    setIsUnlocking(true);
    setError(null);
    try {
      const signature = await signMessageAsync({ message: RECOVERY_MESSAGE });
      const derived = deriveKeysFromSignature(signature as Hex);
      sessionRef.current.setSession(address, derived);
      setKeys(derived);

      if (poolConfigured) {
        const cachedMerkle = await loadMerkleState(chainId, SHIELDED_POOL_ADDRESS);
        if (cachedMerkle) {
          setTree(new PoseidonMerkleTree(cachedMerkle.leaves));
          setLastSyncedBlock(cachedMerkle.lastSyncedBlock);
        }
        const cachedVault = await loadOwnerVault({
          chainId,
          poolAddress: SHIELDED_POOL_ADDRESS,
          ownerPubKey: derived.ownerPubKey,
          backupEncKey: derived.backupEncKey,
        }).catch(() => null);
        if (cachedVault) {
          setNotes(cachedVault.notes);
          setTransactLogs(cachedVault.transactLogs ?? []);
          setNullifierTxMap(cachedVault.nullifierTxMap ?? {});
          setSpentNullifiers(cachedVault.spentNullifiers);
        }
        await syncNow(derived);
      }
      return derived;
    } catch (err) {
      const message =
        err instanceof Error && /rejected|denied/i.test(err.message)
          ? "Signature request cancelled in wallet."
          : err instanceof Error
            ? err.message
            : "Could not derive shielded identity.";
      setError(message);
      return null;
    } finally {
      setIsUnlocking(false);
    }
  }, [address, chainId, isConnected, poolConfigured, signMessageAsync, syncNow]);

  const lockIdentity = useCallback(() => {
    sessionRef.current.clear();
    resetReactSessionState();
  }, [resetReactSessionState]);

  const wipeLocalCache = useCallback(async () => {
    await wipeAllVaultData();
    setNotes([]);
    setTransactLogs([]);
    setNullifierTxMap({});
    setTree(new PoseidonMerkleTree());
    setSpentNullifiers([]);
    setLastSyncedBlock(null);
    setRootParityOk(true);
    setRejectedMalformed(0);
  }, []);

  const restoreFromBackupSession = useCallback(
    async (
      restoredKeys: ZebracatKeySet,
      restoredNotes: ShieldedNoteRecord[],
      restoredNullifiers: bigint[]
    ) => {
      if (address) {
        sessionRef.current.setSession(address, restoredKeys);
      }
      setKeys(restoredKeys);
      setNotes(restoredNotes);
      setSpentNullifiers(restoredNullifiers);
      if (poolConfigured) {
        await saveOwnerVault({
          chainId,
          poolAddress: SHIELDED_POOL_ADDRESS,
          ownerPubKey: restoredKeys.ownerPubKey,
          backupEncKey: restoredKeys.backupEncKey,
          payload: {
            notes: restoredNotes,
            spentNullifiers: restoredNullifiers,
          },
        });
        await syncNow(restoredKeys);
      }
    },
    [address, chainId, poolConfigured, syncNow]
  );

  const shieldedBalance = useMemo(() => getShieldedBalance(notes), [notes]);
  const transactions = useMemo(
    () =>
      keys
        ? buildActivityTransactions({
            notes,
            myOwnerPubKey: keys.ownerPubKey,
            transactLogs,
            nullifierTxMap,
          })
        : [],
    [keys, notes, transactLogs, nullifierTxMap]
  );

  const value = useMemo<ShieldedWalletContextValue>(
    () => ({
      keys,
      notes,
      transactions,
      tree,
      spentNullifiers,
      shieldedBalance,
      lastSyncedBlock,
      rootParityOk,
      rejectedMalformed,
      isUnlocking,
      isSyncing,
      syncProgress,
      error,
      poolConfigured,
      unlockWithWallet,
      syncNow,
      lockIdentity,
      wipeLocalCache,
      restoreFromBackupSession,
    }),
    [
      keys,
      notes,
      transactions,
      tree,
      spentNullifiers,
      shieldedBalance,
      lastSyncedBlock,
      rootParityOk,
      rejectedMalformed,
      isUnlocking,
      isSyncing,
      syncProgress,
      error,
      poolConfigured,
      unlockWithWallet,
      syncNow,
      lockIdentity,
      wipeLocalCache,
      restoreFromBackupSession,
    ]
  );

  return (
    <ShieldedWalletContext.Provider value={value}>
      {children}
    </ShieldedWalletContext.Provider>
  );
}

export function useShieldedWallet(): ShieldedWalletContextValue {
  const ctx = useContext(ShieldedWalletContext);
  if (!ctx) {
    throw new Error("useShieldedWallet must be used within ShieldedWalletProvider");
  }
  return ctx;
}
