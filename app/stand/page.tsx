import Stand from "./Stand";

export const metadata = {
  title: "HumanPass | Stand",
};

export const dynamic = "force-dynamic";

export default async function Page() {
  const noticeVersion = process.env.HP_STAND_KEY && process.env.HP_STAND_ORIGIN
    ? process.env.HP_STAND_NOTICE_VERSION
    : undefined;
  return <Stand noticeVersion={noticeVersion} />;
}
