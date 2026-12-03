import { readFileSync } from "node:fs";
import type { ChainFile, ChainPool } from "./types";

export function readChain(): ChainFile {
  return JSON.parse(readFileSync("data/chain.json", "utf8")) as ChainFile;
}

export function chainPool(file: ChainFile, poolId: string): ChainPool {
  const pool = file.pools[poolId];
  if (!pool) throw new Error("온체인에 등록되지 않은 선박 풀입니다.");
  return pool;
}
