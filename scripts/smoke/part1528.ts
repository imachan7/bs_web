// smoke パート1528（#1425：任意の「[ソウルコア]で払っていたら」追加効果は支払い自動モードでも選べる）
import { assert, getCard } from "./helpers"
import { soulCorePaymentChoosable } from "../../shared/cost"

const HAKUSHO = "BS33-079" // 白晶防壁（白・マジック・コスト4・フラッシュ専用）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HAKUSHO).name === "白晶防壁" && getCard(HAKUSHO).type === "magic" && getCard(HAKUSHO).cost === 4, "HAKUSHOは白晶防壁")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

console.log("=== 1. paidWithSoulCore を参照するカードはコスト1以上で選択対象 ===")
{
    assert(soulCorePaymentChoosable(getCard(HAKUSHO), 2) === true, "白晶防壁は軽減後コスト2で[ソウルコア]支払いを選べる")
    assert(soulCorePaymentChoosable(getCard(HAKUSHO), 4) === true, "白晶防壁はコスト4でも選べる")
}

console.log("=== 2. コスト0では選べない（余計に支払えない） ===")
{
    assert(soulCorePaymentChoosable(getCard(HAKUSHO), 0) === false, "コスト0では[ソウルコア]を支払いに使えない")
}

console.log("=== 3. 参照しないカードは対象外（自動即送信のまま） ===")
{
    assert(soulCorePaymentChoosable(getCard(VANILLA), 1) === false, "バニラは支払いシートを強制しない")
}

console.log("すべてのチェックに合格しました 🎉（part1527）")
