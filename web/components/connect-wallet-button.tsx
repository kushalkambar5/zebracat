"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Copy01Icon, Link01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import {
  useChainId,
  useConnect,
  useConnection,
  useConnectors,
  useDisconnect,
  useSwitchChain,
  type Connector,
} from "wagmi";
import {
  addQdayAevumNetwork,
  isWalletConnectConfigured,
  QDAY_AEVUM_ADD_CHAIN_PARAM,
  qdayAevum,
} from "@/lib/wagmi";

interface ConnectWalletButtonProps {
  fullWidth?: boolean;
  size?: "md" | "lg";
  align?: "left" | "right";
  menuPlacement?: "bottom" | "top";
  disconnectedLabel?: string;
  onAction?: () => void;
}

function subscribeMounted() {
  return () => {};
}

function useMounted() {
  return useSyncExternalStore(
    subscribeMounted,
    () => true,
    () => false
  );
}

function shortenAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function getErrorCode(err: unknown): number | undefined {
  if (typeof err !== "object" || err === null) return undefined;
  if ("code" in err && typeof (err as { code?: unknown }).code === "number") {
    return (err as { code: number }).code;
  }
  if ("cause" in err) {
    return getErrorCode((err as { cause?: unknown }).cause);
  }
  return undefined;
}

export function ConnectWalletButton({
  fullWidth = false,
  size = "md",
  align = "right",
  menuPlacement = "bottom",
  disconnectedLabel = "Connect Wallet",
  onAction,
}: ConnectWalletButtonProps) {
  const mounted = useMounted();
  const {
    address,
    isConnected,
    chainId: connectedChainId,
    connector: activeConnector,
  } = useConnection();
  const activeChainId = useChainId();
  const connectors = useConnectors();
  const {
    mutateAsync: connectAsync,
    isPending: isConnecting,
    reset: resetConnect,
  } = useConnect();
  const { mutate: disconnect } = useDisconnect();
  const { mutateAsync: switchChainAsync, isPending: isSwitching } =
    useSwitchChain();

  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const effectiveChainId = connectedChainId ?? activeChainId;
  const isWrongNetwork = isConnected && effectiveChainId !== qdayAevum.id;

  const hasInjectedProvider =
    mounted &&
    typeof window !== "undefined" &&
    "ethereum" in window &&
    Boolean((window as Window & { ethereum?: unknown }).ethereum);

  const hasDiscoveredInjected = connectors.some(
    (connector) =>
      connector.type === "injected" && connector.id !== "injected"
  );

  const selectableConnectors = connectors.filter((connector) => {
    if (connector.id === "injected") {
      return hasInjectedProvider && !hasDiscoveredInjected;
    }
    return true;
  });

  useEffect(() => {
    if (!menuOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen]);

  async function connectWith(connector: Connector) {
    setWalletError(null);
    resetConnect();
    if (connector.id === "walletConnect") {
      setMenuOpen(false);
    }
    try {
      await connectAsync({ connector });
      setMenuOpen(false);
      onAction?.();
    } catch (err) {
      const isCancelled =
        err instanceof Error &&
        /rejected|cancelled|canceled|closed/i.test(err.message);
      const message = isCancelled
        ? "Connection request cancelled in your wallet."
        : connector.id === "walletConnect"
          ? "Could not connect via WalletConnect. Approve the request in your mobile wallet and try again."
          : "Could not connect wallet. Unlock your browser wallet and try again.";
      setWalletError(message);
      setMenuOpen(true);
    }
  }

  async function handleDisconnectedClick() {
    setWalletError(null);

    if (selectableConnectors.length > 1) {
      setMenuOpen((prev) => !prev);
      return;
    }

    if (selectableConnectors.length === 1) {
      await connectWith(selectableConnectors[0]);
      return;
    }

    setWalletError(
      isWalletConnectConfigured
        ? "No EVM wallet detected. Install a browser wallet or connect via WalletConnect."
        : "No EVM browser wallet detected. Install MetaMask, open this site inside a wallet browser, or set NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID for mobile browsers."
    );
    setMenuOpen((prev) => !prev);
  }

  async function handleSwitchToQday() {
    setWalletError(null);
    try {
      await switchChainAsync({
        chainId: qdayAevum.id,
        addEthereumChainParameter: QDAY_AEVUM_ADD_CHAIN_PARAM,
      });
    } catch (err) {
      const code = getErrorCode(err);
      if (code === 4902) {
        try {
          await addQdayAevumNetwork(activeConnector);
        } catch {
          setWalletError("Could not add QDay Aevum Testnet to your wallet.");
        }
      } else {
        setWalletError("Switch network cancelled or not supported by wallet.");
      }
    }
  }

  async function handleCopyAddress() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures.
    }
  }

  function handleDisconnect() {
    disconnect();
    setMenuOpen(false);
    setWalletError(null);
    onAction?.();
  }

  const baseButtonClasses = fullWidth
    ? "inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-[10px] px-5 text-[15px] font-medium transition-[transform,opacity,background-color,border-color] duration-150 ease-out active:scale-[0.96]"
    : size === "lg"
      ? "inline-flex h-11 cursor-pointer items-center justify-center rounded-[10px] px-6 text-[15px] font-medium transition-[transform,opacity,background-color,border-color] duration-150 ease-out active:scale-[0.96]"
      : "inline-flex h-10 cursor-pointer items-center justify-center rounded-[8px] px-4 text-[14px] font-medium transition-[transform,opacity,background-color,border-color] duration-150 ease-out active:scale-[0.96]";

  const menuHorizontalClass = align === "left" ? "left-0" : "right-0";
  const menuVerticalClass =
    menuPlacement === "top" ? "bottom-full mb-2" : "top-full mt-2";

  if (!mounted || !isConnected || !address) {
    return (
      <div
        ref={containerRef}
        className={`relative ${fullWidth ? "w-full" : "inline-block"}`}
      >
        <button
          type="button"
          onClick={handleDisconnectedClick}
          disabled={!mounted || isConnecting}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className={`${baseButtonClasses} bg-[var(--cta-bg)] text-[var(--cta-fg)] hover:opacity-90 disabled:cursor-wait disabled:opacity-75`}
        >
          {isConnecting ? "Connecting…" : disconnectedLabel}
        </button>

        {menuOpen ? (
          <div
            role="menu"
            className={`z-50 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-2 shadow-[0_10px_28px_rgba(0,0,0,0.14)] ${
              fullWidth
                ? "mt-2 w-full"
                : `absolute ${menuVerticalClass} ${menuHorizontalClass} w-72 max-w-[calc(100vw-2rem)]`
            }`}
          >
            {selectableConnectors.length > 0 ? (
              <div className="flex flex-col gap-1">
                <p className="px-2.5 py-1.5 text-[12px] font-medium text-[var(--fg-muted)]">
                  Select a wallet
                </p>
                {selectableConnectors.map((connector) => (
                  <button
                    key={connector.uid}
                    type="button"
                    role="menuitem"
                    onClick={() => connectWith(connector)}
                    className="flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-[6px] px-2.5 text-left text-[14px] font-medium text-[var(--fg)] transition-colors duration-150 hover:bg-[var(--bg-subtle)]"
                  >
                    <span className="truncate">{connector.name}</span>
                    <span className="shrink-0 text-[11px] font-normal text-[var(--fg-muted)]">
                      {connector.id === "walletConnect" ? "Mobile & QR" : "Browser"}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}

            {walletError ? (
              <div className="px-2.5 py-2 text-[13px] leading-[1.5] text-[var(--fg-muted)]">
                <p className="text-[var(--fg)]">{walletError}</p>
                <a
                  href="https://metamask.io/download/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--fg)] underline decoration-[var(--border-strong)] underline-offset-4 hover:decoration-[var(--fg)]"
                >
                  <span>Install MetaMask</span>
                  <HugeiconsIcon
                    icon={Link01Icon}
                    size={13}
                    strokeWidth={1.7}
                    color="currentColor"
                    aria-hidden="true"
                  />
                </a>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative ${fullWidth ? "w-full" : "inline-block"}`}
    >
      <button
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        className={`${baseButtonClasses} gap-2 border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--fg)] hover:bg-[var(--bg-subtle)]`}
      >
        <span className="font-mono text-[13px] tabular-nums">
          {shortenAddress(address)}
        </span>
        {isWrongNetwork ? (
          <span className="rounded-[4px] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent)]">
            Wrong Network
          </span>
        ) : null}
      </button>

      {menuOpen ? (
        <div
          role="menu"
          className={`z-50 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-2 shadow-[0_10px_28px_rgba(0,0,0,0.14)] ${
            fullWidth
              ? "mt-2 w-full"
              : `absolute ${menuVerticalClass} ${menuHorizontalClass} w-64 max-w-[calc(100vw-2rem)]`
          }`}
        >
          <div className="border-b border-[var(--border)] px-2.5 pb-2.5 pt-1">
            <p className="text-[12px] text-[var(--fg-muted)]">Connected</p>
            <p className="mt-0.5 font-mono text-[13px] tabular-nums text-[var(--fg)]">
              {shortenAddress(address)}
            </p>
            <p className="mt-1 text-[12px] text-[var(--fg-muted)]">
              {isWrongNetwork
                ? `Chain ${effectiveChainId} (Switch required)`
                : "QDay Aevum Testnet (44005)"}
            </p>
          </div>

          <div className="mt-1.5 flex flex-col gap-1">
            {isWrongNetwork ? (
              <button
                type="button"
                role="menuitem"
                onClick={handleSwitchToQday}
                disabled={isSwitching}
                className="flex h-9 w-full cursor-pointer items-center justify-between rounded-[6px] bg-[var(--accent-soft)] px-2.5 text-[13px] font-medium text-[var(--accent)] transition-opacity duration-150 hover:opacity-90 disabled:opacity-60"
              >
                <span>
                  {isSwitching ? "Switching…" : "Switch to QDay Aevum"}
                </span>
              </button>
            ) : null}

            <button
              type="button"
              role="menuitem"
              onClick={handleCopyAddress}
              className="flex h-9 w-full cursor-pointer items-center justify-between rounded-[6px] px-2.5 text-[13px] font-medium text-[var(--fg)] transition-colors duration-150 hover:bg-[var(--bg-subtle)]"
            >
              <span>{copied ? "Copied Address" : "Copy Address"}</span>
              <HugeiconsIcon
                icon={copied ? Tick02Icon : Copy01Icon}
                size={14}
                strokeWidth={1.7}
                color="currentColor"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={handleDisconnect}
              className="flex h-9 w-full cursor-pointer items-center justify-between rounded-[6px] px-2.5 text-[13px] font-medium text-[var(--fg-muted)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
            >
              <span>Disconnect</span>
            </button>
          </div>

          {walletError ? (
            <p className="mt-1.5 border-t border-[var(--border)] px-2.5 pt-2 text-[12px] text-[var(--accent)]">
              {walletError}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
