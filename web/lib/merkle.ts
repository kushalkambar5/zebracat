import { poseidon2 } from "poseidon-lite";
import { keccak256, toBytes } from "viem";
import { SNARK_SCALAR_FIELD } from "./keys";

export const TREE_DEPTH = 20;
export const MAX_LEAVES = 1 << TREE_DEPTH;
export const ZERO_VALUE = BigInt(keccak256(toBytes("zebracat"))) % SNARK_SCALAR_FIELD;

export const MERKLE_ZEROS: readonly bigint[] = (() => {
  const zeros: bigint[] = [ZERO_VALUE];
  for (let level = 1; level < TREE_DEPTH; level++) {
    const prev = zeros[level - 1];
    zeros.push(poseidon2([prev, prev]));
  }
  return zeros;
})();

export const EMPTY_TREE_ROOT: bigint = (() => {
  const last = MERKLE_ZEROS[TREE_DEPTH - 1];
  return poseidon2([last, last]);
})();

/**
 * Local 20-level incremental Poseidon Merkle tree matching ShieldedPool.sol 1:1.
 */
export class PoseidonMerkleTree {
  readonly depth = TREE_DEPTH;
  readonly zeros = MERKLE_ZEROS;
  private layers: bigint[][];

  constructor(initialLeaves: bigint[] = []) {
    this.layers = Array.from({ length: this.depth + 1 }, () => []);
    this.layers[this.depth] = [EMPTY_TREE_ROOT];
    for (let i = 0; i < initialLeaves.length; i += 2) {
      if (i + 1 < initialLeaves.length) {
        this.insertPair(initialLeaves[i], initialLeaves[i + 1]);
      } else {
        this.insert(initialLeaves[i]);
      }
    }
  }

  get nextIndex(): number {
    return this.layers[0].length;
  }

  get root(): bigint {
    return this.layers[this.depth][0];
  }

  get leaves(): bigint[] {
    return [...this.layers[0]];
  }

  insert(leaf: bigint): number {
    const idx = this.layers[0].length;
    if (idx >= MAX_LEAVES) {
      throw new Error("Merkle tree is full");
    }
    this.layers[0].push(leaf);
    let curIdx = idx;
    let curHash = leaf;

    for (let level = 0; level < this.depth; level++) {
      const isRight = (curIdx & 1) === 1;
      const siblingIdx = isRight ? curIdx - 1 : curIdx + 1;
      const sibling =
        siblingIdx < this.layers[level].length
          ? this.layers[level][siblingIdx]
          : this.zeros[level];
      const left = isRight ? sibling : curHash;
      const right = isRight ? curHash : sibling;
      curHash = poseidon2([left, right]);
      curIdx >>= 1;
      if (curIdx < this.layers[level + 1].length) {
        this.layers[level + 1][curIdx] = curHash;
      } else {
        this.layers[level + 1].push(curHash);
      }
    }
    return idx;
  }

  /**
   * Inserts a pair of leaves (leaf0 at even slot, leaf1 at odd slot), updating the
   * tree root once at the end of the pair—matching ShieldedPool._insertPair().
   */
  insertPair(leaf0: bigint, leaf1: bigint): number {
    const firstIdx = this.layers[0].length;
    if (firstIdx % 2 !== 0) {
      throw new Error(`insertPair requires even nextIndex, got ${firstIdx}`);
    }
    if (firstIdx + 2 > MAX_LEAVES) {
      throw new Error("Merkle tree is full");
    }

    this.layers[0].push(leaf0, leaf1);
    let curIdx = firstIdx >> 1;
    let curHash = poseidon2([leaf0, leaf1]);

    if (curIdx < this.layers[1].length) {
      this.layers[1][curIdx] = curHash;
    } else {
      this.layers[1].push(curHash);
    }

    for (let level = 1; level < this.depth; level++) {
      const isRight = (curIdx & 1) === 1;
      const siblingIdx = isRight ? curIdx - 1 : curIdx + 1;
      const sibling =
        siblingIdx < this.layers[level].length
          ? this.layers[level][siblingIdx]
          : this.zeros[level];
      const left = isRight ? sibling : curHash;
      const right = isRight ? curHash : sibling;
      curHash = poseidon2([left, right]);
      curIdx >>= 1;
      if (curIdx < this.layers[level + 1].length) {
        this.layers[level + 1][curIdx] = curHash;
      } else {
        this.layers[level + 1].push(curHash);
      }
    }

    return firstIdx;
  }

  getPathElements(leafIndex: number): bigint[] {
    if (leafIndex < 0 || leafIndex >= this.layers[0].length) {
      throw new Error(`Leaf index ${leafIndex} out of range`);
    }
    const pathElements: bigint[] = [];
    let curIdx = leafIndex;
    for (let level = 0; level < this.depth; level++) {
      const siblingIdx = (curIdx ^ 1) >>> 0;
      const sibling =
        siblingIdx < this.layers[level].length
          ? this.layers[level][siblingIdx]
          : this.zeros[level];
      pathElements.push(sibling);
      curIdx >>= 1;
    }
    return pathElements;
  }

  verifyPath(
    leaf: bigint,
    leafIndex: number,
    pathElements: bigint[],
    expectedRoot: bigint = this.root
  ): boolean {
    if (pathElements.length !== this.depth) return false;
    let cur = leaf;
    let idx = leafIndex;
    for (let level = 0; level < this.depth; level++) {
      const sibling = pathElements[level];
      cur = (idx & 1) === 1 ? poseidon2([sibling, cur]) : poseidon2([cur, sibling]);
      idx >>= 1;
    }
    return cur === expectedRoot;
  }

  serialize(): string[] {
    return this.layers[0].map((leaf) => leaf.toString());
  }

  static deserialize(leaves: string[]): PoseidonMerkleTree {
    return new PoseidonMerkleTree(leaves.map((l) => BigInt(l)));
  }
}
