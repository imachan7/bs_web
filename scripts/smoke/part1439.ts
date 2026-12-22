// smoke パート1439（#1268 項目8＋10：kind:"keyword" のキーワード専用軸と
// reviveOnDestroy の scope×軸を、型ファイル側の許可表で validate が落とすこと）
import { assert, getCard} from "./helpers"
import { validateCards} from "../validate-cards"

const ARMOR = "BS02-040" // ロブスターク（）
const TENSHO = "BS04-010" // 雷帝エール・クレル（）
const FUSHI = "BS09-014" // 闇騎士ボールス（）
const KYOKA = "BS19-009" // 流星の剣使いダマスクス（）
const GRANT_ARMOR = "BS02-101" // リフレクションアーマー（付与）
const REVIVE_SELF = "BS02-052" // チャガマル（scope:"self"）
const REVIVE_OWN_ALL = "BS02-079" // 紫水晶の森（scope:"ownAll"）
const REVIVE_OWN_NEXUS = "SD16-008" // 鉄壁なる巨人城塞（scope:"ownNexus"）
const REVIVE_OPPONENT_ALL = "PB12-03" // 喜劇王ペンタン（scope:"opponentAll"）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

type Obj = Record<string, unknown>

// 実カードを複製して、対象エントリに変異を加えたものが validate で落ちることを見る
function broken(cardId: string, kind: string, mutate: (e: Obj) => void, label: string, keyword?: string, scope?: string): void {
const card = structuredClone(getCard(cardId)) as unknown as { effects: Obj[]}
const entry = card.effects.find((e) => e.kind === kind && (keyword === undefined || e.keyword === keyword) && (scope === undefined || e.scope === scope))
assert(entry!== undefined, `${cardId} に kind:"${kind}" のエントリがある`)
if (!entry) return
mutate(entry)
const issues = validateCards([card as never])
assert(issues.length > 0, `${label} は validate で落ちる（実際: ${issues.map((i) => i.message).join(" / ") || "素通り"}）`)
}

console.log("=== 前提: 実データは検査を通る ===")
{
assert(getCard(ARMOR).name === "ロブスターク", "BS02-040はロブスターク")
assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLA確認")
for (const id of [ARMOR, TENSHO, FUSHI, KYOKA, GRANT_ARMOR, REVIVE_SELF, REVIVE_OWN_ALL, REVIVE_OWN_NEXUS, REVIVE_OPPONENT_ALL]) {
const issues = validateCards([getCard(id)])
assert(issues.length === 0, `${id} の実データは検査を通る（実際: ${issues.map((i) => i.message).join(" / ")}）`)
}
}

console.log("=== 1. kind:\"keyword\" の専用軸：対象外・必須欠落・排他違反を落とす ===")
{
// 装甲に転召の軸を書く（読み手が読まない）
broken(ARMOR, "keyword", (e) => { e.minCost = 5}, "装甲への minCost", "armor")
// 装甲の colors 欠落（色が決まらず一度も防げない）
broken(ARMOR, "keyword", (e) => { delete e.colors}, "装甲の colors 欠落", "armor")
// 装甲に colorsFrom:"selfColors"（読み手は heavyArmor/superArmor だけ見る）
broken(ARMOR, "keyword", (e) => { delete e.colors; e.colorsFrom = "selfColors"}, "装甲への colorsFrom:selfColors", "armor")
// 転召の dest 欠落
broken(TENSHO, "keyword", (e) => { delete e.dest}, "転召の dest 欠落", "tensho")
// 転召に minCost と familyFilter の両方（排他）
broken(TENSHO, "keyword", (e) => { e.familyFilter = "武装"}, "転召の minCost＋familyFilter", "tensho")
// 不死の引き金なし（triggerCosts も triggerFamilies も無いと一度も引き金にならない）
broken(FUSHI, "keyword", (e) => { delete e.triggerCosts}, "不死の引き金欠落", "fushi")
// 強化の種類欠落（kyokaBonus が数えない）
broken(KYOKA, "keyword", (e) => { delete e.kyoka}, "強化の kyoka 欠落", "kyoka")
// 許可表に無いキーワードの宣言エントリ（実挙動の置き場が決まっていない）
broken(ARMOR, "keyword", (e) => { e.keyword = "rensa"; delete e.colors}, "表に無いキーワードの宣言", "armor")
}

console.log("=== 2. keywordGrant／期間つき付与の専用軸を落とす ===")
{
// 装甲付与の colors 欠落
broken(GRANT_ARMOR, "keywordGrant", (e) => { delete e.colors}, "装甲付与の colors 欠落", "armor")
// 装甲付与に強化の軸を書く
broken(GRANT_ARMOR, "keywordGrant", (e) => { e.kyoka = "bpDestroy"}, "装甲付与への kyoka", "armor")
}

console.log("=== 3. reviveOnDestroy の scope×軸：対象外軸・併用違反を落とす ===")
{
// self 経路で keywordFilter は読まれない（制限が消えて発火する fail-open）
broken(REVIVE_SELF, "reviveOnDestroy", (e) => { e.keywordFilter = "clash"}, "scope:self への keywordFilter")
// ownAll 経路で requireOwnFieldHasName は読まれない
broken(REVIVE_OWN_ALL, "reviveOnDestroy", (e) => { e.requireOwnFieldHasName = "紫水晶の森"}, "scope:ownAll への requireOwnFieldHasName")
// グループ復活の3形の併用
broken(REVIVE_OWN_ALL, "reviveOnDestroy", (e) => { e.perDestroyed = true; e.pickMany = true}, "perDestroyed＋pickMany")
// cost 本軸2つ（2つ目は払われない）
broken(REVIVE_SELF, "reviveOnDestroy", (e) => { e.cost = { handDiscardOne: true, reserveOneToTrash: true}}, "cost 本軸2つ")
// cost 修飾軸の単独（alsoFromTegamoto は handDiscardOne が無いと読まれない）
broken(REVIVE_SELF, "reviveOnDestroy", (e) => { e.cost = { alsoFromTegamoto: true}}, "cost.alsoFromTegamoto 単独")
// when の未知軸（条件が無言で消える）
broken(REVIVE_SELF, "reviveOnDestroy", (e) => { (e.when as Obj).byOpponentEffekt = true}, "when の未知軸")
// opponentAll に cost（支払者が逆になる）
broken(REVIVE_OPPONENT_ALL, "reviveOnDestroy", (e) => { e.cost = { reserveOneToTrash: true } }, "scope:opponentAll への cost", undefined, "opponentAll")
// ownNexus に when（固定実装で読まれない）
broken(REVIVE_OWN_NEXUS, "reviveOnDestroy", (e) => { e.when = { byOpponent: true}}, "scope:ownNexus への when")
// ownNexus の cost が exhaustSelf 以外
broken(REVIVE_OWN_NEXUS, "reviveOnDestroy", (e) => { e.cost = { reserveOneToTrash: true}}, "scope:ownNexus の cost 差し替え")
}

console.log("すべてのチェックに合格しました 🎉（part1439）")
