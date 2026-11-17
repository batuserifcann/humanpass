import { getHumanPassStatus } from "@/lib/humanpass-sdk";

export async function checkIsHuman(address: string): Promise<boolean> {
  return (await getHumanPassStatus(address)).isHuman;
}
