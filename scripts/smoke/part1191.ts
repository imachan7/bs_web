// smoke パート1191（P14 u02：【オンステージ】の attackInstead 枠、相手の場のスピリット/アルティメット数の上限、全効果を失わせる）
import { act, assert, giveTimed, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { summonDenial } from "../../server/src/logic/summonGate"

const GRIEFIA = "P14-16" // グリーフィア・ダルク（黄・コスト5・私服）
const KOTONE = "P14-27" // 悠久の歌姫 ことね（黄・コスト7・詩姫）
const FONNINA = "P14-42" // ［ミッションスクール］フォンニーナ（黄・コスト3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULT = "BS24-062" // アルティメット・ダークウィッチ（紫・アルティメット）
const BRAVE = "BS24-080" // アーマードハーレー（紫・ブレイヴ）
const COSTUME = "TEST-1191-DRESS" // 系統「衣装」の偽の「グリーフィア・ダルク」
const OTHER = "TEST-1191-OTHER" // 系統「衣装」だが名前が別の偽カード
const PRIVATE = "TEST-1191-PRIVATE" // 名前は同じだが系統「衣装」でない偽カード
CARD_DB.set(COSTUME, { ...getCard(GRIEFIA), cardId: COSTUME, name: "［ドレス］グリーフィア・ダルク", family: ["詩姫", "衣装"], effects: [] })
CARD_DB.set(OTHER, { ...getCard(GRIEFIA), cardId: OTHER, name: "［ドレス］サヤ・シャイン", family: ["詩姫", "衣装"], effects: [] })
CARD_DB.set(PRIVATE, { ...getCard(GRIEFIA), cardId: PRIVATE, name: "グリーフィア・ダルク", family: ["詩姫", "私服"], effects: [] })

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GRIEFIA).name === "グリーフィア・ダルク" && getCard(GRIEFIA).type === "spirit", "GRIEFIAはグリーフィア・ダルク")
    assert(getCard(KOTONE).name === "悠久の歌姫 ことね" && getCard(KOTONE).family.includes("詩姫"), "KOTONEは詩姫")
    assert(getCard(FONNINA).name === "［ミッションスクール］フォンニーナ", "FONNINAはフォンニーナ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(ULT).type === "ultimate" && getCard(BRAVE).type === "brave", "ULTはアルティメット・BRAVEはブレイヴ")
}

function game(seed: string, phase: "main" | "attack" = "attack"): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = phase
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
const names = (s: GameState, pid: PlayerId): string[] => s.players[pid].field.spirits.map((i) => getCard(i.cardId).name)

console.log("=== 1. 【オンステージ】：デッキの下に戻し、手札の衣装を無償召喚して1枚引く ===")
{
    const s = game("os1")
    const me = put(s, "p1", GRIEFIA, 3)
    s.players.p1.hand = [COSTUME]
    const deckBefore = s.players.p1.deck.length
    assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "P14-16-e1" }) === null, "アタックステップで使える")
    assert(names(s, "p1").join() === "［ドレス］グリーフィア・ダルク", "手札の衣装が召喚された")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === GRIEFIA, "使ったスピリットがデッキの一番下にある")
    assert(s.players.p1.hand.length === 1 && s.players.p1.deck.length === deckBefore + 1 - 1, "1枚引いた（戻した1枚ぶん増えて、引いて減る）")
}

console.log("=== 2. 【オンステージ】が使えない場面 ===")
{
    const noCandidate = (label: string, hand: string[]): void => {
        const s = game("os2" + label)
        const me = put(s, "p1", GRIEFIA, 3)
        s.players.p1.hand = hand
        assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "P14-16-e1" }) !== null, `${label}：使えない`)
        assert(s.players.p1.field.spirits.some((i) => i.instanceId === me.instanceId), `${label}：戻されない`)
    }
    noCandidate("手札に何も無い", [])
    noCandidate("名前が別", [OTHER])
    noCandidate("系統が衣装でない", [PRIVATE])
    {
        const s = game("os2rest")
        const me = put(s, "p1", GRIEFIA, 3)
        me.isRested = true
        s.players.p1.hand = [COSTUME]
        assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "P14-16-e1" }) !== null, "疲労状態では使えない")
    }
    {
        const s = game("os2main", "main")
        const me = put(s, "p1", GRIEFIA, 3)
        s.players.p1.hand = [COSTUME]
        assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "P14-16-e1" }) !== null, "メインステップでは使えない")
    }
    {
        const s = game("os2opp")
        s.turnPlayer = "p2"
        const me = put(s, "p1", GRIEFIA, 3)
        s.players.p1.hand = [COSTUME]
        assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "P14-16-e1" }) !== null, "相手のターンには使えない")
    }
    {
        const s = game("os2cant")
        const me = put(s, "p1", GRIEFIA, 3)
        s.players.p1.hand = [COSTUME]
        giveTimed(s, me, { type: "cantAttack" })
        assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "P14-16-e1" }) !== null, "このターンアタックできない個体は使えない")
    }
}

console.log("=== 3. ことね：詩姫3体以上の間、相手はスピリット/アルティメットを合計3体までしか召喚できない ===")
{
    const base = (n: number, oppSpirits: number, seed: string): GameState => {
        const s = game(seed)
        put(s, "p1", KOTONE, 3)
        for (let i = 1; i < n; i++) put(s, "p1", COSTUME, 1)
        for (let i = 0; i < oppSpirits; i++) put(s, "p2", VANILLA, 1)
        return s
    }
    const deny = (s: GameState, cardId: string, cause: "normal" | "effect" = "normal"): string | null => summonDenial(s, { pid: "p2", cardId, from: "hand", cause })
    const s1 = base(3, 3, "cap1")
    assert(deny(s1, VANILLA) !== null, "詩姫3体・相手3体：4体目のスピリットは召喚できない")
    assert(deny(s1, VANILLA, "effect") !== null, "効果による召喚も止まる")
    assert(deny(s1, ULT) !== null, "アルティメットも止まる")
    assert(summonDenial(s1, { pid: "p2", cardId: BRAVE, from: "hand", cause: "normal" }) === null, "ブレイヴの召喚は止まらない")
    assert(summonDenial(s1, { pid: "p1", cardId: VANILLA, from: "hand", cause: "normal" }) === null, "自分の召喚は止まらない")
    assert(deny(base(3, 2, "cap2"), VANILLA) === null, "相手2体なら3体目は召喚できる")
    assert(deny(base(2, 3, "cap3"), VANILLA) === null, "詩姫が2体（ことね含む）なら止まらない")
}

console.log("=== 4. ことね：バトル時に相手のスピリット1体の効果をこのターン失わせる（Lv2・Lv3） ===")
{
    const blockedBy = (cores: number, seed: string): ReturnType<typeof createInstance> => {
        const s = game(seed)
        s.turnPlayer = "p2"
        const k = put(s, "p1", KOTONE, cores)
        const atk = put(s, "p2", VANILLA, 1)
        assert(act(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手がアタック")
        assert(act(s, "p1", { type: "pass" }) === null && act(s, "p2", { type: "pass" }) === null, "フラッシュを両者パス")
        assert(act(s, "p1", { type: "block", instanceId: k.instanceId }) === null, "ことねでブロック")
        return atk
    }
    assert(blockedBy(2, "kb2").timedEffectsDisabled === true, "Lv2：ブロック時に相手のアタッカーが効果を失う")
    assert(blockedBy(1, "kb1").timedEffectsDisabled !== true, "Lv1：発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part1191）")
