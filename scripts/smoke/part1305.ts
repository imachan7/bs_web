// smoke パート1305（#865 サーバー側の選択待ち修正：ステッパーに非数値が混ざらない／断るボタンが二重にならない）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { BUNSHIN_CARD_ID } from "../../server/src/logic/keywords/bunshin"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ATTACKER = "BS01-008" // メタルバーン（赤・コスト3・バニラ）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・マジック・フラッシュBP+2000）
const ISFIL = "BS07-X27" // 大天使イスフィール（黄・magicRepeatGrant）
const MAGU = "BS14-011" // 焔竜魔皇マ・グー（赤・placeCoresGather）
const SEA_MOUTH = "BS20-072" // 海の主の大口（青・ネクサス・Lv2 attackEffectsToll）
const DANGALO = "BS24-089" // 巻き上がるダンガロ山脈（緑・ネクサス・bunshinCoreFromVoid）
const IBIS = "BS25-023" // ナイトアイビス（緑・bunshinStack）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(ATTACKER).name === "メタルバーン" && getCard(ATTACKER).cost === 3, "ATTACKER")
    assert(getCard(DOUBLE_DRAW).name === "ダブルドロー" && getCard(DOUBLE_DRAW).type === "magic", "DOUBLE_DRAW")
    assert(getCard(ISFIL).name === "大天使イスフィール" && getCard(ISFIL).type === "spirit", "ISFIL")
    assert(getCard(MAGU).name === "焔竜魔皇マ・グー" && getCard(MAGU).type === "spirit", "MAGU")
    assert(getCard(SEA_MOUTH).name === "海の主の大口" && getCard(SEA_MOUTH).type === "nexus", "SEA_MOUTH")
    assert(getCard(DANGALO).name === "巻き上がるダンガロ山脈" && getCard(DANGALO).type === "nexus", "DANGALO")
    assert(getCard(IBIS).name === "ナイトアイビス" && getCard(IBIS).type === "spirit", "IBIS")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. bunshin：ボイド／リザーブ選択は stepper にならず、枚数選択は stepper になる ===")
{
    const s = game("bunshin-void")
    s.players.p1.field.nexuses.push(createInstance(DANGALO, 1, 1))
    const src = createInstance(VANILLA, 1, 1)
    s.players.p1.field.spirits.push(src)
    refreshLevelAsOverrides(s)
    resolveAction(s, "p1", src, { type: "bunshin", max: 1 })
    assert(s.pendingChoice?.options?.join(",") === "ボイドから置く,リザーブから置く", "ボイド／リザーブの2択が出る")
    assert(s.pendingChoice?.stepper === undefined, "非数値の2択に stepper が付かない")
    assert(act(s, "p1", { type: "resolveChoice", option: "ボイドから置く" }) === null, "ボイドから置くを選ぶ")
    assert(s.pendingChoice?.options?.join(",") === "0,1" && s.pendingChoice?.stepper === true, "続く枚数選択（数値のみ）は stepper になる")
}

console.log("=== 2. bunshinStack：重ねる／重ねないは stepper にならない ===")
{
    const setup = (seed: string) => {
        const s = game(seed)
        const host = createInstance(BUNSHIN_CARD_ID, 1, 1)
        host.bunshinOf = VANILLA
        const other = createInstance(BUNSHIN_CARD_ID, 1, 1)
        other.bunshinOf = VANILLA
        s.players.p1.field.spirits.push(host, other)
        refreshLevelAsOverrides(s)
        resolveAction(s, "p1", host, { type: "bunshinStack" })
        return { s, host }
    }
    const { s: s1, host: h1 } = setup("bstack-yes")
    assert(s1.pendingChoice?.options?.join(",") === "分身スピリット（1体目）,重ねない", "重ねる候補と重ねないが出る")
    assert(s1.pendingChoice?.stepper === undefined, "非数値の選択に stepper が付かない")
    assert(act(s1, "p1", { type: "resolveChoice", option: "分身スピリット（1体目）" }) === null, "重ねるを選ぶ")
    assert(h1.stackedBunshin !== undefined, "動く場面：分身スピリットが重なる")

    const { s: s2, host: h2 } = setup("bstack-no")
    assert(act(s2, "p1", { type: "resolveChoice", option: "重ねない" }) === null, "重ねないを選ぶ")
    assert(h2.stackedBunshin === undefined, "動かない場面：重ねなければそのまま")
}

console.log("=== 3. placeCoresGather：ステッパーは数値のみで「やめる」は optional の skipLabel ===")
{
    const setup = (seed: string) => {
        const s = game(seed)
        const magu = createInstance(MAGU, 1, 1)
        s.players.p1.field.spirits.push(magu)
        s.players.p1.trashCores = 3
        refreshLevelAsOverrides(s)
        assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
        return { s, magu }
    }
    const { s: s1, magu: m1 } = setup("gather-pick")
    assert(s1.pendingChoice?.stepper === true, "個数選択は stepper")
    assert(s1.pendingChoice?.options?.join(",") === "1,2,3", "options に非数値が混ざらない")
    assert(s1.pendingChoice?.optional === true && s1.pendingChoice?.skipLabel === "やめる", "やめるは skipLabel に出ている")
    assert(act(s1, "p1", { type: "resolveChoice", option: "2" }) === null, "2個を選ぶ")
    assert(m1.cores === 3 && s1.players.p1.trashCores === 1, "動く場面：2個置かれる")

    const { s: s2, magu: m2 } = setup("gather-skip")
    assert(act(s2, "p1", { type: "resolveChoice" }) === null, "スキップでやめる")
    assert(s2.pendingChoice === null && m2.cores === 1 && s2.players.p1.trashCores === 3, "動かない場面：スキップで0個のまま終える")
}

console.log("=== 4. attackEffectsToll：選択肢に「置かない」があるため optional:false ===")
{
    const setup = (seed: string) => {
        const s = game(seed)
        const atk = createInstance(ATTACKER, 1, 1)
        s.players.p1.field.spirits.push(atk)
        s.players.p2.field.nexuses.push(createInstance(SEA_MOUTH, 1, 2))
        refreshLevelAsOverrides(s)
        assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
        return { s }
    }
    const { s: s1 } = setup("toll-pay")
    assert(s1.pendingChoice?.attackEffectsToll !== undefined, "attackEffectsToll の確認が出る")
    assert(s1.pendingChoice?.options?.join(",") === "置く,置かない", "2択が出る")
    assert(s1.pendingChoice?.optional === false, "optional:false で断るボタンが二重にならない")
    const before = s1.players.p1.reserve
    assert(act(s1, "p1", { type: "resolveChoice", option: "置く" }) === null, "置くを選ぶ")
    assert(s1.players.p1.reserve === before - 1 && !s1.battle?.attackEffectsSuppressed, "動く場面：1コア払って抑制されない")

    const { s: s2 } = setup("toll-decline")
    const before2 = s2.players.p1.reserve
    assert(act(s2, "p1", { type: "resolveChoice", option: "置かない" }) === null, "置かないを選ぶ")
    assert(s2.players.p1.reserve === before2 && s2.battle?.attackEffectsSuppressed === true, "動かない場面：置かず効果が抑制される")
}

console.log("=== 5. magicRepeat：選択肢に「発揮しない」があるため optional:false ===")
{
    const setup = (seed: string) => {
        const s = game(seed)
        const isfil = createInstance(ISFIL, 1, 1)
        s.players.p1.field.spirits.push(isfil)
        s.players.p1.hand = [DOUBLE_DRAW]
        refreshLevelAsOverrides(s)
        assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(act(s, "p1", { type: "attack", instanceId: isfil.instanceId }) === null, "アタック宣言")
        assert(act(s, "p2", { type: "pass" }) === null, "相手がフラッシュをパス")
        const baseBp = effectiveBp(s, "p1", isfil)
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, targetInstanceId: isfil.instanceId }) === null, "マジック使用")
        assert(s.pendingChoice?.magicFreeChoice !== undefined, "無償化の確認が出る")
        assert(act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "無償で使用する")
        return { s, isfil, baseBp }
    }
    const { s: s1, isfil: i1, baseBp: bp1 } = setup("mrepeat-yes")
    assert(s1.pendingChoice?.magicRepeat !== undefined, "magicRepeat の確認が出る")
    assert(s1.pendingChoice?.options?.join(",") === "もう1度発揮する,発揮しない", "2択が出る")
    assert(s1.pendingChoice?.optional === false, "optional:false で断るボタンが二重にならない")
    assert(act(s1, "p1", { type: "resolveChoice", option: "もう1度発揮する" }) === null, "もう1度発揮する")
    assert(effectiveBp(s1, "p1", i1) === bp1 + 4000, "動く場面：2周目でさらに BP+2000")

    const { s: s2, isfil: i2, baseBp: bp2 } = setup("mrepeat-no")
    assert(act(s2, "p1", { type: "resolveChoice", option: "発揮しない" }) === null, "発揮しない")
    assert(effectiveBp(s2, "p1", i2) === bp2 + 2000, "動かない場面：1周目のみ BP+2000")
}

console.log("すべてのチェックに合格しました 🎉（part1305）")
