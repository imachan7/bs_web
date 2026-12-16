// smoke パート1520（BSC20_24 u04：F5 costDelta の nexus+selfHasSoulCore・F6 lastVanished.hadSoulCore・F1 覚醒消滅）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    fireSummonTrigger,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instBaseCost } from "../../shared/rules/level"

const MITSUMATA = "BSC20-019" // 青碧のミツマタオロチ（青・スピリット・コスト7）
const ASHU = "BSC20-020" // 刀将鎧アシュ・ライオン（赤・ブレイヴ・コスト5）
const SUIRAN = "BSC20-021" // 鎧鷹スイラン・ホーク（緑・ブレイヴ・コスト1）
const SUITON = "BSC20-022" // 翠遁之術（緑・マジック・コスト5）
const RAGOU = "BSC20-X01" // 戦国金龍ラゴウ（赤・スピリット・コスト5）
const BASARA = "BSC20-X02" // 鬼神バサラ（紫・スピリット・コスト8）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS4 = "BS01-102" // 主無き古城（紫・ネクサス・コスト4）
const ULT5 = "BS24-059" // アルティメット・プテラトマホーク（赤・アルティメット・コスト5）
const ULT6 = "BS24-063" // アルティメット・ズ・ガイン（紫・アルティメット・コスト6）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MITSUMATA).name === "青碧のミツマタオロチ" && getCard(MITSUMATA).type === "spirit" && getCard(MITSUMATA).cost === 7, "BSC20-019 確認")
    assert(getCard(ASHU).name === "刀将鎧アシュ・ライオン" && getCard(ASHU).type === "brave" && getCard(ASHU).cost === 5, "BSC20-020 確認")
    assert(getCard(SUIRAN).name === "鎧鷹スイラン・ホーク" && getCard(SUIRAN).type === "brave" && getCard(SUIRAN).cost === 1, "BSC20-021 確認")
    assert(getCard(SUITON).name === "翠遁之術" && getCard(SUITON).type === "magic" && getCard(SUITON).cost === 5, "BSC20-022 確認")
    assert(getCard(RAGOU).name === "戦国金龍ラゴウ" && getCard(RAGOU).type === "spirit" && getCard(RAGOU).cost === 5, "BSC20-X01 確認")
    assert(getCard(BASARA).name === "鬼神バサラ" && getCard(BASARA).type === "spirit" && getCard(BASARA).cost === 8, "BSC20-X02 確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002 確認")
    assert(getCard(NEXUS4).name === "主無き古城" && getCard(NEXUS4).type === "nexus" && getCard(NEXUS4).cost === 4, "BS01-102 確認")
    assert(getCard(ULT5).name === "アルティメット・プテラトマホーク" && getCard(ULT5).type === "ultimate" && getCard(ULT5).cost === 5, "BS24-059 確認")
    assert(getCard(ULT6).name === "アルティメット・ズ・ガイン" && getCard(ULT6).type === "ultimate" && getCard(ULT6).cost === 6, "BS24-063 確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, withSoul = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const card = getCard(cardId)
    if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    if (withSoul) s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F5 動く：Lv2＋ソウルコアありで自ネクサスのコストが+2され、強襲疲労でコスト6の相手アルティメットを破壊 ===")
{
    const s = game("f5-works")
    const oro = putSpirit(s, "p1", MITSUMATA, 2, true)
    const ownNex = putNexus(s, "p1", NEXUS4, 0)
    const oppNex = putNexus(s, "p2", NEXUS4, 0)
    const oppUlt = putSpirit(s, "p2", ULT6, 1)

    assert(instBaseCost(ownNex) === 6, `自ネクサスは4+2=6（実際: ${instBaseCost(ownNex)}）`)
    assert(instBaseCost(oppNex) === 4, `相手ネクサスは上がらず4（実際: ${instBaseCost(oppNex)}）`)

    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: oro.instanceId })
    assert(s.players.p2.field.ultimates.every((u) => u.instanceId !== oppUlt.instanceId), "コスト6の相手アルティメットが破壊された")
    assert(s.players.p2.trashCards.includes(ULT6), "破壊された相手アルティメットがトラッシュにある")
    assert(ownNex.isRested === true, `強襲で自ネクサスが疲労した（isRested=${ownNex.isRested}）`)
    assert(oro.isRested === false, `強襲でミツマタオロチが回復した（isRested=${oro.isRested}）`)
}

console.log("=== 2. F5 動かない：ソウルコア無し／Lv1ではコスト4のまま（コスト5以上の相手は破壊できない） ===")
{
    const s1 = game("f5-no-soul")
    const oro1 = putSpirit(s1, "p1", MITSUMATA, 2, false)
    const ownNex1 = putNexus(s1, "p1", NEXUS4, 0)
    const oppUlt1 = putSpirit(s1, "p2", ULT5, 1)

    assert(instBaseCost(ownNex1) === 4, `ソウルコア無しはコスト4のまま（実際: ${instBaseCost(ownNex1)}）`)
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: oro1.instanceId })
    assert(s1.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt1.instanceId), "ソウルコア無しではコスト5の相手を破壊できない")

    const s2 = game("f5-lv1")
    putSpirit(s2, "p1", MITSUMATA, 1, true)
    const ownNex2 = putNexus(s2, "p1", NEXUS4, 0)
    assert(instBaseCost(ownNex2) === 4, `Lv1ではソウルコアありでもコスト4のまま（実際: ${instBaseCost(ownNex2)}）`)
}

console.log("=== 3. F6 動く（非対話）：ソウルコア付き相手アルティメットを召喚時で消滅→相手リザーブ全コアをトラッシュへ ===")
{
    const s = game("f6-works")
    const basara = putSpirit(s, "p1", BASARA, 5, false)
    const oppUlt = putSpirit(s, "p2", ULT5, 5, true)
    s.players.p2.reserve = 4
    s.players.p2.trashCores = 0

    fireSummonTrigger(s, "p1", basara)
    assert(s.players.p2.field.ultimates.every((u) => u.instanceId !== oppUlt.instanceId), "相手アルティメットが消滅した")
    assert(s.players.p2.reserve === 0, `相手リザーブのコアがすべてトラッシュへ移った（残り: ${s.players.p2.reserve}）`)
    // 元リザーブ4＋除去された5個（通常4＋ソウルコア1）＝9（trashCores はソウルコア込み）
    assert(s.players.p2.trashCores === 9, `相手トラッシュのコアが9個（実際: ${s.players.p2.trashCores}）`)
    assert(s.players.p2.soulCore?.zone === "trash", `相手のソウルコアもトラッシュへ移った（実際: ${s.players.p2.soulCore?.zone}）`)
}

console.log("=== 4. F6 動く（対話あり）：PendingChoice でソウルコア付き相手を選んで消滅→再開後にリザーブ全コアがトラッシュへ ===")
{
    const s = game("f6-interactive", true)
    const basara = putSpirit(s, "p1", BASARA, 5, false)
    const oppSp = putSpirit(s, "p2", VANILLA, 2, false)
    const oppUlt = putSpirit(s, "p2", ULT5, 5, true)
    s.players.p2.reserve = 3
    s.players.p2.trashCores = 0

    fireSummonTrigger(s, "p1", basara)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "対象選択の PendingChoice で止まった")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppUlt.instanceId })
    // もしソウルコアを含めるかの確認等が出たら応答して進める
    let guard = 0
    while (s.pendingChoice && guard++ < 5) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options?.[0] !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0] })
        else if (pc.kind === "target") handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else break
    }
    assert(s.pendingChoice === null, "すべての選択が完了した")
    assert(s.players.p2.field.ultimates.every((u) => u.instanceId !== oppUlt.instanceId), "選んだ相手アルティメットが消滅した")
    assert(s.players.p2.field.spirits.some((u) => u.instanceId === oppSp.instanceId), "選ばなかった相手スピリットは残っている")
    assert(s.players.p2.reserve === 0, `対話再開後、相手リザーブが0になった（実際: ${s.players.p2.reserve}）`)
    assert(s.players.p2.soulCore?.zone === "trash", `相手のソウルコアもトラッシュへ移った（実際: ${s.players.p2.soulCore?.zone}）`)
}

console.log("=== 5. F6 動かない：ソウルコア無し消滅／ソウルコアありでも消滅しない場合はリザーブ不変 ===")
{
    const s1 = game("f6-no-soul")
    const basara1 = putSpirit(s1, "p1", BASARA, 5, false)
    const oppUlt1 = putSpirit(s1, "p2", ULT5, 5, false)
    s1.players.p2.reserve = 4
    s1.players.p2.trashCores = 0

    fireSummonTrigger(s1, "p1", basara1)
    assert(s1.players.p2.field.ultimates.every((u) => u.instanceId !== oppUlt1.instanceId), "ソウルコア無しの相手が消滅した")
    assert(s1.players.p2.reserve === 9, `リザーブはトラッシュへ移らず4+5=9（実際: ${s1.players.p2.reserve}）`)
    assert(s1.players.p2.trashCores === 0, `トラッシュのコアは0のまま（実際: ${s1.players.p2.trashCores}）`)

    const s2 = game("f6-not-vanished")
    const basara2 = putSpirit(s2, "p1", BASARA, 2, false)
    const oppUlt2 = putSpirit(s2, "p2", ULT5, 5, true)
    s2.players.p2.reserve = 4
    s2.players.p2.trashCores = 0

    fireSummonTrigger(s2, "p1", basara2)
    assert(s2.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt2.instanceId), "コアが残って消滅しない")
    assert(s2.players.p2.reserve === 6, `消滅しなければリザーブは移らず4+2=6（実際: ${s2.players.p2.reserve}）`)
    assert(s2.players.p2.trashCores === 0, `トラッシュのコアは0のまま（実際: ${s2.players.p2.trashCores}）`)
}

console.log("=== 6. F1（既存確認）：BSC20-X01 覚醒消滅で手札の覚醒持ちを無償召喚／覚醒無しは不可 ===")
{
    const s1 = game("f1-works")
    const ragou = putSpirit(s1, "p1", RAGOU, 1)
    const sac = putSpirit(s1, "p1", VANILLA, 1)
    s1.players.p1.hand = [RAGOU]
    handleAction(s1, "p1", { type: "nextPhase" }) // attack
    handleAction(s1, "p1", { type: "attack", instanceId: ragou.instanceId })
    // フラッシュ①で相手パス → 自分が覚醒で sac のコア1個を ragou へ移して sac を消滅させる
    handleAction(s1, "p2", { type: "pass" })
    handleAction(s1, "p1", { type: "awaken", instanceId: ragou.instanceId, fromInstanceId: sac.instanceId, count: 1 })
    assert(s1.players.p1.field.spirits.filter((x) => x.cardId === RAGOU).length === 2, "手札の覚醒持ち（戦国金龍ラゴウ）が無償召喚された")

    const s2 = game("f1-no-awaken")
    const ragou2 = putSpirit(s2, "p1", RAGOU, 1)
    const sac2 = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [VANILLA]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: ragou2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "awaken", instanceId: ragou2.instanceId, fromInstanceId: sac2.instanceId, count: 1 })
    assert(s2.players.p1.field.spirits.length === 1 && s2.players.p1.hand.includes(VANILLA), "覚醒を持たないスピリットは召喚されない")
}

console.log("すべてのチェックに合格しました 🎉（part1520）")
