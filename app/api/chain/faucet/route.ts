import { checkRateLimit } from "@/lib/chain/rate-limit";
import { PublicKey } from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { chainPool, readChain } from "@/lib/chain/file";
import { allowIx, allowPda, explorerTx } from "@/lib/chain/program";
import { connection, loadKey, send } from "@/lib/chain/send";

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "faucet", 6);
  if (limited) return limited;
  const body = await request.json() as { wallet?: string };
  if (!body.wallet) return Response.json({ error: "지갑 주소가 없습니다." }, { status: 400 });
  let wallet: PublicKey;
  try {
    wallet = new PublicKey(body.wallet);
  } catch {
    return Response.json({ error: "지갑 주소가 아닙니다." }, { status: 400 });
  }
  const file = readChain();
  const pool = chainPool(file, "sc-connector");
  const deployer = loadKey("clearwake-deployer.json");
  const usdcMint = new PublicKey(file.usdcMint);
  const ata = getAssociatedTokenAddressSync(usdcMint, wallet, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  const instructions = [
    createAssociatedTokenAccountIdempotentInstruction(deployer.publicKey, ata, wallet, usdcMint, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
    createMintToInstruction(usdcMint, ata, deployer.publicKey, BigInt(1_000_000_000), [], TOKEN_PROGRAM_ID),
  ];
  const [entry] = allowPda(wallet);
  const existing = await connection().getAccountInfo(entry);
  if (!existing) {
    instructions.push(allowIx(deployer.publicKey, new PublicKey(pool.state), entry, wallet, pool.id));
  }
  try {
    const signature = await send(instructions);
    return Response.json({
      signature,
      explorer: explorerTx(signature),
      ata: ata.toBase58(),
      amount: "1000",
      confirmed: true,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "시험용 달러 코인이나 데모 본인 확인을 마치지 못했습니다.";
    return Response.json({ error: message.slice(0, 400) }, { status: 500 });
  }
}
