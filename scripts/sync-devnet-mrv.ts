/**
 * Opens & submits synthesized 2026 4-publisher MRV oracle reports on Solana Devnet
 * for the 3 on-chain pools (sc-connector, estraden, pyxis-ocean) and updates data/chain.json.
 * Preserves all existing 2025 and 202612 PDAs untouched.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { PublicKey } from "@solana/web3.js";
import { decodeReport, initReportIx, reportPda, valueIx } from "../lib/chain/program";
import { connection, loadKey, send } from "../lib/chain/send";
import type { ChainFile } from "../lib/chain/types";
import { getMrvSynthesis } from "../lib/mrv/load";
import { PUBLISHERS } from "../lib/oracle";

const TARGETS: Array<{ poolId: string; reportId: string; period: number; updatePayoutPeriod?: boolean }> = [
  { poolId: "sc-connector", reportId: "sc-2026", period: 2026, updatePayoutPeriod: true },
  { poolId: "estraden", reportId: "est-2026", period: 2026, updatePayoutPeriod: false },
  { poolId: "pyxis-ocean", reportId: "pyx-2026", period: 2026, updatePayoutPeriod: true },
];

async function main() {
  const rpc = connection();
  const deployer = loadKey("clearwake-deployer.json");
  const publishers = [0, 1, 2, 3].map((i) => loadKey(`publisher-${i}.json`));
  const bal = await rpc.getBalance(deployer.publicKey);
  console.log("deployer:", deployer.publicKey.toBase58(), (bal / 1e9).toFixed(4), "SOL");

  const chain = JSON.parse(readFileSync("data/chain.json", "utf8")) as ChainFile;

  for (const target of TARGETS) {
    const pool = chain.pools[target.poolId];
    const synth = getMrvSynthesis(target.reportId);
    if (!pool || !synth) {
      throw new Error(`Missing pool or synthesis for ${target.poolId}/${target.reportId}`);
    }
    const values = PUBLISHERS.map((pub) => {
      const row = synth.publishers.find((p) => p.publisher === pub);
      if (!row) throw new Error(`Missing publisher ${pub} in ${target.reportId}`);
      return row.value;
    });

    const state = new PublicKey(pool.state);
    const [report] = reportPda(pool.id, target.period);
    const existing = await rpc.getAccountInfo(report);
    if (!existing) {
      console.log(`init_report ${target.poolId} period=${target.period} pda=${report.toBase58()}`);
      await send([initReportIx(deployer.publicKey, state, report, pool.id, target.period)]);
    } else {
      console.log(`report already exists ${target.poolId} period=${target.period} pda=${report.toBase58()}`);
    }

    const curInfo = await rpc.getAccountInfo(report);
    const cur = curInfo ? decodeReport(curInfo.data) : null;
    for (let i = 0; i < 4; i += 1) {
      const filled = cur ? cur.filled[i] === 1 : false;
      if (!filled) {
        const sig = await send(
          [valueIx("submit", publishers[i].publicKey, state, report, pool.id, i, values[i])],
          [publishers[i]],
        );
        console.log(`  submit[${i}] (${PUBLISHERS[i]}) = ${values[i]} tx=${sig}`);
      } else {
        console.log(`  submit[${i}] already filled = ${cur?.values[i]}`);
      }
    }

    const finalInfo = await rpc.getAccountInfo(report);
    const decoded = finalInfo ? decodeReport(finalInfo.data) : null;
    console.log(
      `  final ${target.reportId}: status=${decoded?.status} paused=${decoded?.paused} median=${decoded?.median?.toFixed(2)} ci=[${decoded?.ciLow?.toFixed(2)}, ${decoded?.ciHigh?.toFixed(2)}]`,
    );

    pool.reports[String(target.period)] = {
      address: report.toBase58(),
      baseline: values,
    };
    if (target.updatePayoutPeriod) {
      pool.payoutPeriod = target.period;
    }
  }

  writeFileSync("data/chain.json", `${JSON.stringify(chain, null, 2)}\n`, "utf8");
  const left = await rpc.getBalance(deployer.publicKey);
  console.log("Updated data/chain.json. Remaining SOL:", (left / 1e9).toFixed(4));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
