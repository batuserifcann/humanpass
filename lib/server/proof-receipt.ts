import { encodeFunctionData, parseEventLogs, type Address, type Block, type Hash, type Transaction, type TransactionReceipt } from "viem";
import { humanPassAbi } from "@/lib/contracts/HumanPass.abi";

/** Bind the confirmed transaction and event to this server's issuance request.
 * The contract has no challengeId/nonce field; that binding remains off-chain.
 */
export function getIssuedProofExpiry(
  receipt: TransactionReceipt,
  transaction: Transaction,
  block: Pick<Block, "hash" | "number" | "timestamp">,
  expected: { chainId: number; txHash: Hash; contract: Address; verifier: Address; user: Address; duration: bigint },
): number {
  const same = (a: string | null | undefined, b: string) => a?.toLowerCase() === b.toLowerCase();
  const input = encodeFunctionData({ abi: humanPassAbi, functionName: "issueHumanProof", args: [expected.user, expected.duration] });
  const events = parseEventLogs({
    abi: humanPassAbi,
    eventName: "HumanProofIssued",
    logs: receipt.logs.filter((log) => same(log.address, expected.contract)),
    strict: true,
  });
  const event = events[0];
  if (
    receipt.status !== "success" ||
    !same(receipt.transactionHash, expected.txHash) || !same(transaction.hash, expected.txHash) ||
    transaction.chainId !== expected.chainId ||
    !same(receipt.to, expected.contract) || !same(transaction.to, expected.contract) ||
    !same(receipt.from, expected.verifier) || !same(transaction.from, expected.verifier) ||
    !same(transaction.input, input) ||
    !same(transaction.blockHash, receipt.blockHash) || transaction.blockNumber !== receipt.blockNumber ||
    !same(block.hash, receipt.blockHash) || block.number !== receipt.blockNumber ||
    events.length !== 1 || !event || event.removed ||
    !same(event.transactionHash, expected.txHash) || !same(event.blockHash, receipt.blockHash) ||
    event.blockNumber !== receipt.blockNumber || !same(event.args.user, expected.user) ||
    event.args.validUntil !== block.timestamp + expected.duration ||
    event.args.validUntil > BigInt(Number.MAX_SAFE_INTEGER) ||
    event.args.validUntil <= BigInt(Math.floor(Date.now() / 1000))
  ) {
    throw new Error("PROOF_RECEIPT_MISMATCH");
  }
  return Number(event.args.validUntil);
}
