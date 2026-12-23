// smoke パート1149（BS24 紫 P2：080・064・X04。新しく足した部品の節）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { fireSummonSequence } from "../../server/src/logic/EffectModules"
import { CARD_DB } from "../../server/src/logic/GameState"

const HARLEY = "BS24-080" // アーマードハーレー（紫・ブレイヴ・コスト5）
const TSUCHI = "BS24-014" // ツチグデーモン（紫・コスト2・系統：呪鬼）
const DARKWITCH = "BS24-062" // アルティメット・ダークウィッチ（紫・アルティメット・系統：呪鬼）
const QUETZ = "BS24-064" // アルティメット・ケツァルカトル（紫・アルティメット・コスト7）
const DESPERADO = "BS24-X04" // アルティメット・デスペラード（紫・アルティメット・コスト7）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const KAI = "BS24-087" // 地獄都市カイーナ（紫・ネクサス）
const MEDE = "BS24-X02" // 冥府三巨頭クイン・メドゥーク（紫・コスト8・Lv2からライフダメージをボイドへ）
const SEIMEI = "BS14-X02" // 呪の覇王カオティック・セイメイ（既存の【呪滅撃】。コストはトラッシュのまま）
const JU_ULT = "TEST-1149-JU" // 【呪撃】を持つ偽のアルティメット（アルティメットは「スピリットが疲労したとき」の対象外）
CARD_DB.set(JU_ULT, {
    ...getCard(VANILLA),
    cardId: JU_ULT,
    type: "ultimate",
    levels: [{ level: 1, cores: 1, bp: 5000 }, { level: 2, cores: 2, bp: 6000 }, { level: 3, cores: 3, bp: 7000 }],
    effects: [{ id: `${JU_ULT}-e1`, kind: "keyword", keyword: "jugeki", levels: [1, 2, 3] }],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HARLEY).name === "アーマードハーレー" && getCard(HARLEY).type === "brave", "HARLEYはブレイヴ")
    assert(getCard(TSUCHI).name === "ツチグデーモン" && (getCard(TSUCHI).family ?? []).includes("呪鬼"), "TSUCHIは系統：呪鬼")
    assert(getCard(DARKWITCH).type === "ultimate" && (getCard(DARKWITCH).family ?? []).includes("呪鬼"), "DARKWITCHは系統：呪鬼のアルティメット")
    assert(getCard(QUETZ).name === "アルティメット・ケツァルカトル" && getCard(QUETZ).type === "ultimate", "QUETZはアルティメット")
    assert(getCard(DESPERADO).name === "アルティメット・デスペラード" && getCard(DESPERADO).type === "ultimate", "DESPERADOはアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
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

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 080-1: 呪鬼スピリットの召喚で、トラッシュのハーレーを無償召喚できる ===")
{
    const s = game("harley")
    s.players.p1.trashCards.push(HARLEY)
    const summoned = put(s, "p1", TSUCHI, 1)
    fireSummonSequence(s, "p1", summoned)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === HARLEY), "トラッシュのアーマードハーレーが場に出る")
    assert(!s.players.p1.trashCards.includes(HARLEY), "トラッシュからは無くなる")
}
{
    const s = game("harley-not-family")
    s.players.p1.trashCards.push(HARLEY)
    const summoned = put(s, "p1", VANILLA, 1)
    fireSummonSequence(s, "p1", summoned)
    assert(s.players.p1.trashCards.includes(HARLEY), "呪鬼でなければトラッシュに残る")
}
{
    const s = game("harley-ultimate")
    s.players.p1.trashCards.push(HARLEY)
    const summoned = putUlt(s, "p1", DARKWITCH, 3)
    fireSummonSequence(s, "p1", summoned)
    assert(s.players.p1.trashCards.includes(HARLEY), "呪鬼のアルティメットの召喚では発揮しない")
}

console.log("=== 2. 064-2: 自分のコア除去効果で相手のスピリットが消滅したとき、アルティメットのコアをライフに置ける ===")
{
    const s = game("quetz")
    const src = put(s, "p1", TSUCHI, 1)
    putUlt(s, "p1", QUETZ, 4) // Lv4・維持コア3＋余裕1
    const foe = put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p1", src, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 1 })
    assert(foe.cores === 0, "相手のスピリットのコアが0個になった")
    assert(s.players.p1.life === lifeBefore + 1, "自分のアルティメットのコア1個がライフに置かれた")
    const quetz = s.players.p1.field.ultimates.find((u) => u.cardId === QUETZ)!
    assert(quetz.cores === 3, "コアを置いたのはアルティメット（維持コアは割れていない）")
}
{
    // アルティメットがいなければ置けない（filter が取り元をアルティメットに絞る）
    const s = game("quetz-no-ult")
    const src = put(s, "p1", TSUCHI, 2)
    put(s, "p1", VANILLA, 3) // コアに余裕のあるスピリット
    const foe = put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p1", src, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 1 })
    assert(foe.cores === 0, "相手のスピリットのコアは0個になる")
    assert(s.players.p1.life === lifeBefore, "アルティメットがいなければライフは増えない")
}
{
    // 相手の効果で自分のスピリットが消滅しても発揮しない
    const s = game("quetz-opp-effect")
    const src = put(s, "p2", VANILLA, 1)
    putUlt(s, "p1", QUETZ, 4)
    const mine = put(s, "p1", VANILLA, 1)
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p2", src, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 1 })
    assert(mine.cores === 0, "自分のスピリットのコアが0個になった")
    assert(s.players.p1.life === lifeBefore, "相手の効果ではライフは増えない")
}

console.log("=== 3. X04-3: 自分のアタックステップの間、相手のリザーブ/トラッシュのコア数ぶんBP+1000 ===")
{
    const s = game("desperado")
    const ult = putUlt(s, "p1", DESPERADO, 3) // Lv4・BP16000
    s.phase = "attack"
    s.players.p2.reserve = 2
    s.players.p2.trashCores = 3
    assert(effectiveBp(s, "p1", ult) === 16000 + 5000, "リザーブ2＋トラッシュ3でBP+5000")
}
{
    const s = game("desperado-main")
    const ult = putUlt(s, "p1", DESPERADO, 3)
    s.phase = "main"
    s.players.p2.reserve = 2
    s.players.p2.trashCores = 3
    assert(effectiveBp(s, "p1", ult) === 16000, "メインステップでは加えない")
}
{
    const s = game("desperado-lv3")
    const ult = putUlt(s, "p1", DESPERADO, 1) // Lv3
    s.phase = "attack"
    s.players.p2.reserve = 2
    s.players.p2.trashCores = 3
    assert(effectiveBp(s, "p1", ult) === 11000, "Lv3では加えない")
}

console.log("=== 4. 087-1: アタックステップで呪撃/呪滅撃スピリットが疲労したらドロー（同時疲労でも1回） ===")
{
    // 動く: 相手の効果で自分の呪撃スピリットが疲労 → 1枚ドロー
    const s = game("kaina-one")
    putNexus(s, "p1", KAI, 0) // Lv1
    put(s, "p1", TSUCHI, 1)
    const src = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    const deckBefore = s.players.p1.deck.length
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p2", src, { type: "exhaust", count: 1, filter: { keyword: "jugeki" } })
    assert(s.players.p1.deck.length === deckBefore - 1 && s.players.p1.hand.length === handBefore + 1, "呪撃スピリットの疲労で1枚ドロー")
}
{
    // 動かない: 1回の効果で2体同時に疲労しても、ドローは1回だけ（Q22561）
    const s = game("kaina-two")
    putNexus(s, "p1", KAI, 0)
    put(s, "p1", TSUCHI, 1)
    put(s, "p1", TSUCHI, 1)
    const src = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    const deckBefore = s.players.p1.deck.length
    resolveAction(s, "p2", src, { type: "exhaust", count: 2, filter: { keyword: "jugeki" } })
    assert(s.players.p1.deck.length === deckBefore - 1, "2体同時疲労でもドローは1回だけ")
}
{
    // 動かない: 呪撃/呪滅撃を持たないスピリットの疲労では引かない
    const s = game("kaina-no-keyword")
    putNexus(s, "p1", KAI, 0)
    put(s, "p1", VANILLA, 1)
    const src = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    const deckBefore = s.players.p1.deck.length
    resolveAction(s, "p2", src, { type: "exhaust", count: 1 })
    assert(s.players.p1.deck.length === deckBefore, "呪撃なしのスピリットの疲労では引かない")
}
{
    // 動かない: メインステップの疲労では引かない
    const s = game("kaina-main")
    putNexus(s, "p1", KAI, 0)
    put(s, "p1", TSUCHI, 1)
    const src = put(s, "p2", VANILLA, 1)
    s.phase = "main"
    const deckBefore = s.players.p1.deck.length
    resolveAction(s, "p2", src, { type: "exhaust", count: 1, filter: { keyword: "jugeki" } })
    assert(s.players.p1.deck.length === deckBefore, "メインステップでは引かない")
}
{
    // 動かない: 呪撃を持つアルティメットが疲労しても引かない（「スピリット」のみ）
    const s = game("kaina-ult")
    putNexus(s, "p1", KAI, 0)
    putUlt(s, "p1", JU_ULT, 1)
    const src = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    const deckBefore = s.players.p1.deck.length
    resolveAction(s, "p2", src, { type: "exhaust", count: 1, filter: { kinds: ["ultimate"] } })
    assert(s.players.p1.deck.length === deckBefore, "アルティメットの疲労では引かない")
}

console.log("=== 5. 064-2 追加分: 同時消滅は1回・相手のターンは不発・破壊では不発 ===")
{
    // 1回のコア除去で2体同時に消滅しても、ライフに置くのは1回だけ
    const s = game("quetz-two")
    const src = put(s, "p1", TSUCHI, 2)
    putUlt(s, "p1", QUETZ, 4)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p1", src, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 2 })
    assert(s.players.p2.field.spirits.every((sp) => sp.cores === 0), "相手のスピリット2体が同時に消滅した")
    assert(s.players.p1.life === lifeBefore + 1, "同時消滅でもライフは1個だけ増える")
}
{
    // 相手のターンでは発揮しない
    const s = game("quetz-opp-turn")
    const src = put(s, "p1", TSUCHI, 1)
    putUlt(s, "p1", QUETZ, 4)
    put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p1", src, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 1 })
    assert(s.players.p1.life === lifeBefore, "相手のターンではライフは増えない")
}
{
    // コア0による消滅ではなく破壊では発揮しない
    const s = game("quetz-destroy")
    const src = put(s, "p1", TSUCHI, 2)
    putUlt(s, "p1", QUETZ, 4)
    put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p1", src, { type: "destroy", count: 1 })
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA), "相手のスピリットは破壊された")
    assert(s.players.p1.life === lifeBefore, "破壊ではライフは増えない")
}

console.log("=== 6. X02-3: 呪滅撃のコストも含め、相手のライフのコアはボイドへ（Q4730） ===")
{
    // 動く: Lv2以上のクイン・メドゥークのアタックで減らしたライフのコアはボイドへ
    const s = game("mede-attack")
    const mede = put(s, "p1", MEDE, 3) // Lv2
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: mede.instanceId }) === null, "アタック宣言")
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p2.reserve
    const trashBefore = s.players.p2.trashCores
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.players.p2.life === lifeBefore - 1, "ライフは1減る")
    assert(s.players.p2.reserve === reserveBefore && s.players.p2.trashCores === trashBefore, "コアはリザーブにもトラッシュにも置かれない（ボイドへ）")
}
{
    // 動かない: Lv1ではボイドへ置き換えない（リザーブへ）
    const s = game("mede-lv1")
    const mede = put(s, "p1", MEDE, 1) // Lv1
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: mede.instanceId }) === null, "アタック宣言")
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p2.reserve
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.players.p2.life === lifeBefore - 1 && s.players.p2.reserve === reserveBefore + 1, "Lv1ではコアはリザーブへ")
}
{
    // 動く: 相手の効果で破壊されたときの【呪滅撃】のコストもボイドへ
    const s = game("mede-cost")
    const mede = put(s, "p1", MEDE, 3) // Lv2
    const src = put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    resolveAction(s, "p2", src, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === mede.instanceId), "回復状態で場に残る")
    assert(s.players.p2.life === lifeBefore - 1, "コストとしてライフは1減る")
    assert(s.players.p2.trashCores === trashBefore, "コストのコアはトラッシュに置かれない（ボイドへ）")
}
{
    // 動かない: 付与のない既存の【呪滅撃】（BS14-X02）はコストをトラッシュへ置く（既存挙動不変）
    const s = game("seimei-cost")
    const seimei = put(s, "p1", SEIMEI, 4) // Lv3
    const src = put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    resolveAction(s, "p2", src, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === seimei.instanceId), "回復状態で場に残る")
    assert(s.players.p2.life === lifeBefore - 1 && s.players.p2.trashCores === trashBefore + 1, "既存カードのコストはトラッシュへ")
}

console.log("すべてのチェックに合格しました 🎉（part1149）")
