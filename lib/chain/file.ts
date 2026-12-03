import { readFileSync } from "node:fs";
import type { ChainFile, ChainPool } from "./types";

export function readChain(): ChainFile {
  return JSON.parse(readFileSync("data/chain.json", "utf8")) as ChainFile;
}

export function chainPool(file: ChainFile, poolId: string): ChainPool {
  const pool = file.pools[poolId];
  if (!pool) throw new Error("이 배는 테스트용 네트워크에 없습니다.");
  return pool;
}
