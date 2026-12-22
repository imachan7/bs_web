// smoke パート1344（BSC19-u02：新部品 F29 costMod の名前条件／F32 自己の名前扱いをゾーンでも読む。issue #1019）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { cardNameContains, trashCardNameMatches } from "../../shared/rules"

const DESTROYAH_YOUNG = "BSC19-001" // デストロイア（幼体）（赤・コスト1）
const DESTROYAH = "BSC19-012" // デストロイア（集合体）（赤・コスト6・軽減赤3）
const DORAT = "BSC19-007" // ドラット（赤・コスト4）
const GHIDORAH = "BSC19-014" // 千年竜王・魏怒羅（赤・コスト8）
const JUNIOR = "BSC19-011" // ゴジラジュニア（赤・コスト5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DESTROYAH).name === "デストロイア（集合体）" && getCard(DESTROYAH).cost === 6, "DESTROYAHはデストロイア（集合体）コスト6")
    assert(getCard(DORAT).name === "ドラット" && getCard(DORAT).type === "spirit", "DORATはドラット")
    assert(getCard(GHIDORAH).name === "千年竜王・魏怒羅" && getCard(GHIDORAH).type === "spirit", "GHIDORAHは千年竜王・魏怒羅")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== F29 BSC19-012-1 デストロイア名3体以上で手札の集合体がコスト3扱い（軽減も効く） ===")
{
    const s = game("f29-move")
    put(s, "p1", DESTROYAH_YOUNG)
    put(s, "p1", DESTROYAH_YOUNG)
    put(s, "p1", DESTROYAH_YOUNG)
    // 総コスト3に置き換わり、赤シンボル3つで軽減3まで効いて0
    assert(effectiveCost(s, "p1", getCard(DESTROYAH)) === 0, `デストロイア名3体で集合体はコスト3扱い→軽減後0（実際: ${effectiveCost(s, "p1", getCard(DESTROYAH))}）`)
    // トラッシュからの召喚には効かない（総コスト6のまま、軽減3で3）
    assert(effectiveCost(s, "p1", getCard(DESTROYAH), false, [], false, false) === 3, "手札以外からの召喚ではコスト置き換えが効かない")
}
console.log("=== F29 BSC19-012-1 デストロイア名2体だけ／別名3体では効かない ===")
{
    const s = game("f29-stay")
    put(s, "p1", DESTROYAH_YOUNG)
    put(s, "p1", DESTROYAH_YOUNG)
    put(s, "p1", VANILLA)
    assert(effectiveCost(s, "p1", getCard(DESTROYAH)) === 3, `デストロイア名2体では総コスト6のまま軽減後3（実際: ${effectiveCost(s, "p1", getCard(DESTROYAH))}）`)
    const s2 = game("f29-stay2")
    put(s2, "p1", JUNIOR)
    put(s2, "p1", JUNIOR)
    put(s2, "p1", JUNIOR)
    assert(effectiveCost(s2, "p1", getCard(DESTROYAH)) === 3, "ゴジラ名3体では条件を満たさない")
}

console.log("=== F32 BSC19-014-1 デッキの魏怒羅をドラット（BSC19-007-1）で手札に加えられる ===")
{
    const s = game("f32-move")
    s.players.p1.hand = [DORAT]
    s.players.p1.deck = [VANILLA, GHIDORAH, VANILLA, VANILLA, VANILLA, ...Array.from({ length: 35 }, () => VANILLA)]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ドラットを召喚")
    assert(s.players.p1.hand.includes(GHIDORAH), `オープンした魏怒羅が「キングギドラ」名として手札に加わる（手札: ${s.players.p1.hand.join(",")}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DORAT), "ドラットが場にいる")
}
console.log("=== F32 BSC19-014-1 キングギドラ名でないスピリットは候補にならない／場・トラッシュでも名前が効く ===")
{
    const s = game("f32-stay")
    s.players.p1.hand = [DORAT]
    s.players.p1.deck = [JUNIOR, VANILLA, VANILLA, VANILLA, VANILLA, ...Array.from({ length: 35 }, () => VANILLA)]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ドラットを召喚")
    assert(!s.players.p1.hand.includes(JUNIOR), "ゴジラジュニアは「キングギドラ」名ではないので手札に加わらない")
    const g = put(s, "p1", GHIDORAH)
    assert(cardNameContains(g, "キングギドラ"), "場の魏怒羅も「キングギドラ」名として扱う")
    assert(trashCardNameMatches(GHIDORAH, "キングギドラ", s), "トラッシュの魏怒羅も「キングギドラ」名に一致する")
    assert(!trashCardNameMatches(JUNIOR, "キングギドラ", s), "トラッシュのゴジラジュニアは一致しない")
}

console.log("すべてのチェックに合格しました 🎉（part1344）")
