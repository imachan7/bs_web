// smoke パート1693（SD34 u02：F1 bySelfCombinedBraveWhileCombinedEffect・F2 blockSpiritAllCoresToTrash.count・N1 redirectToHandOnOpponentLeaveTrigger）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import { instColors } from "../../shared/rules/level"
import type { GameState, PlayerId } from "./helpers"

const AMETHYST = "SD34-008" // 水晶龍アメジスト・ドラゴン（紫・コスト6・Lv2=3コア）
const RYUMAJIN = "SD34-X01" // 龍魔神（紫・異魔神ブレイヴ・【右合体時】疲労状態の相手スピリット破壊）
const PENDRAGON = "BS10-066" // 騎士王蛇ペンドラゴン（紫・ブレイヴ・【合体時】アタック時コア1個除去）
const BASKARL = "SD34-010" // 死龍大帝バスカール（紫・コスト8・Lv2=2コア）
const PALACE = "SD34-011" // 紫水晶の古宮殿（紫・ネクサス・Lv2=2コア）
const NEEDLE = "SD34-001" // クリスタニードル（紫・コスト0・『相手によるこのスピリットの消滅/破壊時』相手ネクサス破壊）
const DRAIN = "SD34-013" // ナイトメアドレイン（【バースト：相手による自分のスピリット/アルティメット破壊後】）
const SHAZU = "BS01-036" // シャ・ズー（紫・『このスピリットの破壊時』）
const MOUSE = "BS38-036" // 丙の道化トラペイズマウス（黄・『相手によるこのスピリットの消滅/破壊時』漂精を無償召喚）
const FAIRY = "BS01-083" // ラビクリスタ（白・漂精）
const PEGASIDA = "BS38-RV018" // 天星馬ペガシーダ（黄・破壊時①神皇無償召喚／Lv2破壊時②3枚ドロー）
const MAUCHU = "BS38-X05" // 子の十二神皇マウチュー（黄・神皇・Lv1=1コア・Lv2=2コア）
const SOKOKIDAN = "BS14-091" // 双光気弾（【バースト：相手による自分のスピリット破壊後】2枚ドロー）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS = "BS01-101" // 古龍の縄張り（赤・ネクサス）
const SUPER_ARMOR = "P14-10" // タンク・モービル・チャーチル（Lv1・Lv2【超装甲：紫】）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(AMETHYST).name === "水晶龍アメジスト・ドラゴン" && getCard(AMETHYST).type === "spirit", "AMETHYSTは水晶龍アメジスト・ドラゴン")
    assert(getCard(RYUMAJIN).name === "龍魔神" && getCard(RYUMAJIN).type === "brave", "RYUMAJINは龍魔神")
    assert(getCard(PENDRAGON).name === "騎士王蛇ペンドラゴン" && getCard(PENDRAGON).type === "brave", "PENDRAGONは騎士王蛇ペンドラゴン")
    assert(getCard(BASKARL).name === "死龍大帝バスカール" && getCard(BASKARL).type === "spirit", "BASKARLは死龍大帝バスカール")
    assert(getCard(PALACE).name === "紫水晶の古宮殿" && getCard(PALACE).type === "nexus", "PALACEは紫水晶の古宮殿")
    assert(getCard(NEEDLE).name === "クリスタニードル" && getCard(NEEDLE).effect.includes("相手によるこのスピリットの消滅/破壊時"), "NEEDLEは相手による消滅/破壊時持ち")
    assert(getCard(DRAIN).name === "ナイトメアドレイン" && getCard(DRAIN).effect.includes("破壊後"), "DRAINは破壊後バースト")
    assert(getCard(SHAZU).name === "シャ・ズー" && getCard(SHAZU).effect.includes("このスピリットの破壊時"), "SHAZUはこのスピリットの破壊時持ち")
    assert(getCard(MOUSE).name === "丙の道化トラペイズマウス" && getCard(MOUSE).effect.includes("相手によるこのスピリットの消滅/破壊時"), "MOUSEは相手による消滅/破壊時召喚持ち")
    assert(getCard(FAIRY).name === "ラビクリスタ" && getCard(FAIRY).family.includes("漂精"), "FAIRYは漂精スピリット")
    assert(getCard(PEGASIDA).name === "天星馬ペガシーダ" && getCard(PEGASIDA).effects.filter((e) => e.kind === "triggered" && e.trigger === "onDestroy").length === 2, "PEGASIDAは破壊時効果を2つ持つ")
    assert(getCard(MAUCHU).name === "子の十二神皇マウチュー" && getCard(MAUCHU).family.includes("神皇"), "MAUCHUは神皇スピリット")
    assert(getCard(SOKOKIDAN).name === "双光気弾" && getCard(SOKOKIDAN).effect.includes("相手による自分のスピリット破壊後"), "SOKOKIDANは破壊後バースト")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).effect === "", "VANILLAはバニラ")
    assert(getCard(NEXUS).name === "古龍の縄張り" && getCard(NEXUS).type === "nexus", "NEXUSはネクサス")
    assert(getCard(SUPER_ARMOR).name === "タンク・モービル・チャーチル" && getCard(SUPER_ARMOR).effect.includes("【超装甲：紫】"), "SUPER_ARMORは【超装甲：紫】持ち")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function toBlockWindow(s: GameState): void {
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "アタック側フラッシュパス")
}

console.log("=== 1. F1 動く（破壊）：合体している異魔神の【右合体時】効果で相手スピリットを破壊したときライフ1減少（Q16808） ===")
{
    const s = game("f1-destroy-imajin", true)
    const host = putSpirit(s, "p1", AMETHYST, 3) // Lv2
    const brave = putSpirit(s, "p1", RYUMAJIN, 0)
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId }) === null, "異魔神と合体")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "右に合体" }) === null, "右に合体を選ぶ")
    s.interactiveTargets = false
    const target = putSpirit(s, "p2", VANILLA, 1)
    target.isRested = true
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック宣言")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === target.instanceId), `龍魔神の右合体時効果で相手スピリットが破壊された（log=${s.log.slice(-5).join(" | ")}）`)
    assert(s.players.p2.life === lifeBefore - 1, `水晶龍のF1効果で相手ライフが1減る（期待=${lifeBefore - 1}, 実際=${s.players.p2.life}）`)
}

console.log("=== 2. F1 動く（消滅）：合体しているブレイヴの【合体時】効果で相手スピリットを消滅させたときライフ1減少 ===")
{
    const s = game("f1-vanish-brave")
    const host = putSpirit(s, "p1", AMETHYST, 3) // Lv2
    const brave = putSpirit(s, "p1", PENDRAGON, 0)
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId }) === null, "ペンドラゴンと合体")
    const target = putSpirit(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック宣言")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === target.instanceId), "ペンドラゴンの合体時コア除去で相手スピリットが消滅した")
    assert(s.players.p2.life === lifeBefore - 1, `水晶龍のF1効果で相手ライフが1減る（期待=${lifeBefore - 1}, 実際=${s.players.p2.life}）`)
}

console.log("=== 3. F1 動かない：バトル破壊（ブレイヴの【合体時】効果でない破壊）ではライフは減らない ===")
{
    const s = game("f1-battle-destroy", true)
    const host = putSpirit(s, "p1", AMETHYST, 3) // Lv2
    const brave = putSpirit(s, "p1", RYUMAJIN, 0)
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId }) === null, "龍魔神と合体")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "右に合体" }) === null, "右に合体を選ぶ")
    s.interactiveTargets = false
    const blocker = putSpirit(s, "p2", VANILLA, 1) // 回復状態なので龍魔神の右合体時破壊の対象外
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック宣言")
    toBlockWindow(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "ブロック後防御側パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "ブロック後アタック側パス")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === blocker.instanceId), "バトルでブロッカーが破壊された")
    assert(s.players.p2.life === lifeBefore, `バトル破壊ではF1は発揮しない（期待=${lifeBefore}, 実際=${s.players.p2.life}）`)
}

console.log("=== 4. F2 動く（interactiveTargets）：ブロック時に相手スピリット1体のコア2個をトラッシュに置く ===")
{
    const s = game("f2-pay-other", true)
    const attacker = putSpirit(s, "p1", BASKARL, 2) // Lv2
    const blocker = putSpirit(s, "p2", VANILLA, 1) // コア1なので自身は支払い不可
    const sacrifice = putSpirit(s, "p2", VANILLA, 2)
    const other = putSpirit(s, "p2", VANILLA, 3)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "バスカールでアタック")
    toBlockWindow(s)
    const trashBefore = s.players.p2.trashCores
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言")
    const pc = s.pendingChoice
    assert(
        pc !== null
        && pc.pid === "p2"
        && pc.candidates.includes(sacrifice.instanceId)
        && pc.candidates.includes(other.instanceId)
        && !pc.candidates.includes(blocker.instanceId),
        "コア2個以上あるスピリットだけが候補になる（コア1のブロッカー自身は除外）"
    )
    assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: other.instanceId }) === null, "コア3個のスピリットから2個支払う")
    assert(s.players.p2.trashCores === trashBefore + 2, "トラッシュにコア2個が置かれた")
    assert(other.cores === 1, "選んだスピリットのコアは3→1になる（すべてではない）")
    assert(s.battle?.blockerInstanceId === blocker.instanceId, "支払い後にブロックが成立する")
}

console.log("=== 5. F2 動く（ブロッカー自身から支払い）：コア3個のブロッカーなら自身から2個支払って残れる ===")
{
    const s = game("f2-pay-self", true)
    const attacker = putSpirit(s, "p1", BASKARL, 2)
    const blocker = putSpirit(s, "p2", VANILLA, 3)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "バスカールでアタック")
    toBlockWindow(s)
    const trashBefore = s.players.p2.trashCores
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言")
    if (s.pendingChoice) {
        assert(s.pendingChoice.candidates.includes(blocker.instanceId), "コア3個のブロッカー自身も候補に入る")
        assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: blocker.instanceId }) === null, "ブロッカー自身を選ぶ")
    }
    assert(s.players.p2.trashCores === trashBefore + 2, "ブロッカー自身からコア2個をトラッシュへ")
    assert(blocker.cores === 1, "ブロッカーのコアは1個残る")
    assert(s.battle?.blockerInstanceId === blocker.instanceId, "ブロック成立")
}

console.log("=== 6. F2 動かない：【超装甲：紫】のみ／コア2個未満のスピリットのみではブロックできない（Q16810・Q16811） ===")
{
    const s1 = game("f2-armor")
    const attacker1 = putSpirit(s1, "p1", BASKARL, 2)
    const blocker1 = putSpirit(s1, "p2", SUPER_ARMOR, 3)
    assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: attacker1.instanceId }) === null, "アタック")
    toBlockWindow(s1)
    assert(handleAction(s1, "p2", { type: "block", instanceId: blocker1.instanceId }) !== null, "【超装甲：紫】しかいないとブロック不可（Q16811）")

    const s2 = game("f2-short-cores")
    const attacker2 = putSpirit(s2, "p1", BASKARL, 2)
    const blocker2 = putSpirit(s2, "p2", VANILLA, 1)
    putSpirit(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: attacker2.instanceId }) === null, "アタック")
    toBlockWindow(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: blocker2.instanceId }) !== null, "どのスピリットもコア1個しかないので2個支払えずブロック不可（Q16810）")
}

console.log("=== 7. N1 動く（破壊時・バースト抑止 Q24202）：相手による破壊時効果を発揮したスピリットは手札に戻り、破壊後バーストは発動できない ===")
{
    const s = game("n1-destroy-hand")
    const attacker = putSpirit(s, "p1", BASKARL, 1) // Lv1 BP7000（F2はLv2なので不発揮）
    putNexus(s, "p1", NEXUS, 0) // クリスタニードルの破壊対象
    putNexus(s, "p2", PALACE, 2) // Lv2
    const needle = putSpirit(s, "p2", NEEDLE, 1)
    placeBurst(s, "p2", DRAIN)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    toBlockWindow(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: needle.instanceId }) === null, "クリスタニードルでブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "攻撃側パス")
    assert(s.players.p1.field.nexuses.length === 0, "クリスタニードルの相手による破壊時効果が発揮してネクサスを破壊した")
    assert(s.players.p2.hand.includes(NEEDLE), "クリスタニードルはトラッシュではなく手札に戻った")
    assert(!s.players.p2.trashCards.includes(NEEDLE), "クリスタニードルはトラッシュにない")
    assert(s.players.p2.burst === DRAIN && s.players.p2.burstSet, "手札に戻ったため破壊後バーストは発動できない（Q24202）")
}

console.log("=== 8. N1 動く（消滅時）：相手による消滅時効果を発揮したスピリットも手札に戻る ===")
{
    const s = game("n1-vanish-hand")
    const host = putSpirit(s, "p1", AMETHYST, 1) // Lv1
    const brave = putSpirit(s, "p1", PENDRAGON, 0)
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId }) === null, "ペンドラゴンと合体")
    putNexus(s, "p1", NEXUS, 0)
    putNexus(s, "p2", PALACE, 2) // Lv2
    putSpirit(s, "p2", NEEDLE, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタックしてコア除去で消滅させる")
    assert(s.players.p1.field.nexuses.length === 0, "クリスタニードルの相手による消滅時効果が発揮した")
    assert(s.players.p2.hand.includes(NEEDLE), "消滅したクリスタニードルはトラッシュではなく手札に戻った")
    assert(!s.players.p2.trashCards.includes(NEEDLE), "トラッシュには行かない")
}

console.log("=== 9. N1 動かない：『このスピリットの破壊時』（Q24203）や紫水晶の古宮殿がLv1のときはトラッシュに行く ===")
{
    const s1 = game("n1-non-opponent-trigger")
    const attacker1 = putSpirit(s1, "p1", BASKARL, 1)
    putNexus(s1, "p2", PALACE, 2) // Lv2
    const shazu = putSpirit(s1, "p2", SHAZU, 1)
    assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: attacker1.instanceId }) === null, "アタック")
    toBlockWindow(s1)
    assert(handleAction(s1, "p2", { type: "block", instanceId: shazu.instanceId }) === null, "シャ・ズーでブロック")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "防御側パス")
    assert(handleAction(s1, "p1", { type: "pass" }) === null, "攻撃側パス")
    assert(s1.players.p2.trashCards.includes(SHAZU), "『このスピリットの破壊時』はN1対象外でトラッシュに行く（Q24203）")
    assert(!s1.players.p2.hand.includes(SHAZU), "手札には戻らない")

    const s2 = game("n1-palace-lv1")
    const attacker2 = putSpirit(s2, "p1", BASKARL, 1)
    putNexus(s2, "p1", NEXUS, 0)
    putNexus(s2, "p2", PALACE, 0) // Lv1
    const needle2 = putSpirit(s2, "p2", NEEDLE, 1)
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: attacker2.instanceId }) === null, "アタック")
    toBlockWindow(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: needle2.instanceId }) === null, "クリスタニードルでブロック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "防御側パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "攻撃側パス")
    assert(s2.players.p2.trashCards.includes(NEEDLE), "紫水晶の古宮殿がLv1なのでトラッシュに行く")
    assert(!s2.players.p2.hand.includes(NEEDLE), "手札には戻らない")
}

console.log("=== 10. N1 動く（破壊待機→解決途中でコア0になり消滅待機へ切り替わり）：印を引き継いで手札に戻る（CONFIRMED_RULES 19行目） ===")
{
    const s = game("n1-destroy-to-vanish", true)
    const attacker = putSpirit(s, "p1", BASKARL, 1) // Lv1 BP7000
    putNexus(s, "p2", PALACE, 2) // Lv2
    const mouse = putSpirit(s, "p2", MOUSE, 1) // BP1000・コア1
    s.players.p2.reserve = 0
    s.players.p2.hand = [FAIRY]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    toBlockWindow(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: mouse.instanceId }) === null, "トラペイズマウスでブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "攻撃側パス")
    for (let i = 0; i < 8 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "card") {
            const idx = pc.cardIndices?.[0]
            if (idx === undefined) throw new Error("召喚候補のカードインデックスがない")
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: idx }) === null, `召喚するカードを選ぶ（index=${idx}）`)
        } else if (pc.candidates.includes(mouse.instanceId)) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: mouse.instanceId }) === null, "マウスを選ぶ")
        } else if (pc.candidates.length > 0 && pc.candidates[0] !== undefined) {
            const first = pc.candidates[0]
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: first }) === null, `候補を選ぶ（${pc.kind}:${first}）`)
        } else if (pc.options && pc.options.length > 0) {
            const pick = pc.options.find((o) => o.includes("ラビクリスタ")) ?? pc.options[0]
            if (pick === undefined) throw new Error("選択肢が空")
            if (pick === "コア1個（Lv1）") {
                assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pick, paySources: [{ instanceId: mouse.instanceId, count: 1 }] }) === null, "破壊待機マウスのコア1個を召喚コアに支払う")
            } else {
                assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pick }) === null, `選択に答える（${pick}）`)
            }
        } else {
            throw new Error(`未処理の pendingChoice: ${JSON.stringify({ kind: pc.kind, prompt: pc.prompt, candidates: pc.candidates, options: pc.options, cardIndices: pc.cardIndices })}`)
        }
    }
    assert(s.log.some((line) => line.includes("丙の道化トラペイズマウスはコアがなくなり、消滅した。")), `破壊待機から消滅待機に切り替わった（log=${s.log.slice(-6).join(" | ")}）`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === FAIRY), "ラビクリスタが場に出た")
    assert(s.players.p2.hand.includes(MOUSE), "消滅待機に切り替わってもN1の印を引き継いで手札に戻る")
    assert(!s.players.p2.trashCards.includes(MOUSE), "トラッシュには行かない")
}

console.log("=== 11. 破壊待機→消滅待機（未解決の同じスピリットの『破壊時』）：動く／動かない（CONFIRMED_RULES 19行目） ===")
{
    // 動く（対照）：リザーブから支払ってペガシーダのコアを残すと、2つ目のLv2破壊時効果（3枚ドロー）が発揮する
    const sOk = game("destroy-to-vanish-second-ondestroy-ok", true)
    const attackerOk = putSpirit(sOk, "p1", BASKARL, 1) // Lv1 BP7000
    const pegasidaOk = putSpirit(sOk, "p2", PEGASIDA, 2) // Lv2 BP6000
    sOk.players.p2.reserve = 1
    sOk.players.p2.hand = [MAUCHU]
    sOk.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
    assert(handleAction(sOk, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sOk, "p1", { type: "attack", instanceId: attackerOk.instanceId }) === null, "アタック")
    toBlockWindow(sOk)
    assert(handleAction(sOk, "p2", { type: "block", instanceId: pegasidaOk.instanceId }) === null, "ペガシーダでブロック")
    assert(handleAction(sOk, "p2", { type: "pass" }) === null, "防御側パス")
    assert(handleAction(sOk, "p1", { type: "pass" }) === null, "攻撃側パス")
    for (let i = 0; i < 10 && sOk.pendingChoice; i++) {
        const pc = sOk.pendingChoice
        if (pc.kind === "card") {
            const idx = pc.cardIndices?.[0]
            if (idx === undefined) throw new Error("召喚候補がない")
            assert(handleAction(sOk, pc.pid, { type: "resolveChoice", cardIndex: idx }) === null, "マウチューを選ぶ")
        } else if (pc.options && pc.options.length > 0) {
            const pick = pc.options.find((o) => o === "発動する" || o === "はい" || o.includes("マウチュー") || o === "コア1個（Lv1）") ?? pc.options[0]
            if (pick === undefined) throw new Error("選択肢が空")
            if (pick === "コア1個（Lv1）") {
                assert(handleAction(sOk, pc.pid, { type: "resolveChoice", option: pick }) === null, "リザーブから1個払う")
            } else {
                assert(handleAction(sOk, pc.pid, { type: "resolveChoice", option: pick }) === null, `選択に答える（${pick}）`)
            }
        } else {
            throw new Error(`未処理の pendingChoice: ${JSON.stringify({ kind: pc.kind, prompt: pc.prompt, options: pc.options })}`)
        }
    }
    assert(sOk.players.p2.field.spirits.some((sp) => sp.cardId === MAUCHU), "対照：マウチューが召喚された")
    assert(sOk.players.p2.hand.length === 3, `対照：破壊待機のままなので2つ目のLv2破壊時（3枚ドロー）が発揮した（hand=${sOk.players.p2.hand.length}）`)

    // 動かない：1つ目の破壊時効果の召喚コアをペガシーダ自身の2個で払って消滅待機に変わると、2つ目の破壊時効果（3枚ドロー）は発揮しない
    const sNg = game("destroy-to-vanish-second-ondestroy-ng", true)
    const attackerNg = putSpirit(sNg, "p1", BASKARL, 1) // Lv1 BP7000
    const pegasidaNg = putSpirit(sNg, "p2", PEGASIDA, 2) // Lv2 BP6000・コア2
    sNg.players.p2.reserve = 0
    sNg.players.p2.hand = [MAUCHU]
    sNg.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
    assert(handleAction(sNg, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sNg, "p1", { type: "attack", instanceId: attackerNg.instanceId }) === null, "アタック")
    toBlockWindow(sNg)
    assert(handleAction(sNg, "p2", { type: "block", instanceId: pegasidaNg.instanceId }) === null, "ペガシーダでブロック")
    assert(handleAction(sNg, "p2", { type: "pass" }) === null, "防御側パス")
    assert(handleAction(sNg, "p1", { type: "pass" }) === null, "攻撃側パス")
    for (let i = 0; i < 10 && sNg.pendingChoice; i++) {
        const pc = sNg.pendingChoice
        if (pc.kind === "card") {
            const idx = pc.cardIndices?.[0]
            if (idx === undefined) throw new Error("召喚候補がない")
            assert(handleAction(sNg, pc.pid, { type: "resolveChoice", cardIndex: idx }) === null, "マウチューを選ぶ")
        } else if (pc.options && pc.options.length > 0) {
            const pick = pc.options.find((o) => o === "発動する" || o === "はい" || o.includes("マウチュー") || o === "コア2個（Lv2）") ?? pc.options[0]
            if (pick === undefined) throw new Error("選択肢が空")
            if (pick === "コア2個（Lv2）") {
                assert(handleAction(sNg, pc.pid, { type: "resolveChoice", option: pick, paySources: [{ instanceId: pegasidaNg.instanceId, count: 2 }] }) === null, "破壊待機ペガシーダのコア2個を払って0個にする")
            } else {
                assert(handleAction(sNg, pc.pid, { type: "resolveChoice", option: pick }) === null, `選択に答える（${pick}）`)
            }
        } else {
            throw new Error(`未処理の pendingChoice: ${JSON.stringify({ kind: pc.kind, prompt: pc.prompt, options: pc.options })}`)
        }
    }
    assert(sNg.log.some((line) => line.includes("天星馬ペガシーダはコアがなくなり、消滅した。")), `消滅待機へ切り替わった（log=${sNg.log.slice(-6).join(" | ")}）`)
    assert(sNg.players.p2.field.spirits.some((sp) => sp.cardId === MAUCHU), "1つ目の効果でマウチューが召喚された")
    assert(sNg.players.p2.hand.length === 0, `消滅待機に変わったため未解決の2つ目の破壊時効果（3枚ドロー）は発揮しない（hand=${sNg.players.p2.hand.length}）`)
}

console.log("=== 12. 破壊待機→消滅待機（破壊後バースト）：動く／動かない（CONFIRMED_RULES 19行目） ===")
{
    // 動く（対照）：リザーブから支払って破壊待機のままトラッシュへ行けば破壊後バースト（双光気弾）が発動する
    const sOk = game("destroy-to-vanish-burst-ok", true)
    const attackerOk = putSpirit(sOk, "p1", BASKARL, 1) // Lv1 BP7000
    const mouseOk = putSpirit(sOk, "p2", MOUSE, 1) // BP1000・コア1
    sOk.players.p2.reserve = 1
    sOk.players.p2.hand = [FAIRY]
    sOk.players.p2.deck = [VANILLA, VANILLA, VANILLA]
    placeBurst(sOk, "p2", SOKOKIDAN)
    assert(handleAction(sOk, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sOk, "p1", { type: "attack", instanceId: attackerOk.instanceId }) === null, "アタック")
    toBlockWindow(sOk)
    assert(handleAction(sOk, "p2", { type: "block", instanceId: mouseOk.instanceId }) === null, "マウスでブロック")
    assert(handleAction(sOk, "p2", { type: "pass" }) === null, "防御側パス")
    assert(handleAction(sOk, "p1", { type: "pass" }) === null, "攻撃側パス")
    let burstOfferedOk = false
    for (let i = 0; i < 10 && sOk.pendingChoice; i++) {
        const pc = sOk.pendingChoice
        if (pc.prompt.includes("バースト")) burstOfferedOk = true
        if (pc.kind === "card") {
            const idx = pc.cardIndices?.[0]
            if (idx === undefined) throw new Error("召喚候補がない")
            assert(handleAction(sOk, pc.pid, { type: "resolveChoice", cardIndex: idx }) === null, "ラビクリスタを選ぶ")
        } else if (pc.options && pc.options.length > 0) {
            const pick = pc.options.find((o) => o === "発動する" || o === "はい" || o.includes("ラビクリスタ") || o === "コア1個（Lv1）") ?? pc.options[0]
            if (pick === undefined) throw new Error("選択肢が空")
            assert(handleAction(sOk, pc.pid, { type: "resolveChoice", option: pick }) === null, `選択に答える（${pick}）`)
        } else {
            throw new Error(`未処理の pendingChoice: ${JSON.stringify({ kind: pc.kind, prompt: pc.prompt, options: pc.options })}`)
        }
    }
    assert(burstOfferedOk && sOk.players.p2.burst === null && sOk.players.p2.hand.length === 2, `対照：破壊待機のままなので双光気弾が発動して2枚ドローした（offered=${burstOfferedOk}, burst=${sOk.players.p2.burst}, hand=${sOk.players.p2.hand.length}）`)

    // 動かない：解決途中でマウスのコアを払って0個になり消滅待機へ変わると、破壊後バースト（双光気弾）は発動できない
    const sNg = game("destroy-to-vanish-burst-ng", true)
    const attackerNg = putSpirit(sNg, "p1", BASKARL, 1) // Lv1 BP7000
    const mouseNg = putSpirit(sNg, "p2", MOUSE, 1) // BP1000・コア1
    sNg.players.p2.reserve = 0
    sNg.players.p2.hand = [FAIRY]
    sNg.players.p2.deck = [VANILLA, VANILLA, VANILLA]
    placeBurst(sNg, "p2", SOKOKIDAN)
    assert(handleAction(sNg, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sNg, "p1", { type: "attack", instanceId: attackerNg.instanceId }) === null, "アタック")
    toBlockWindow(sNg)
    assert(handleAction(sNg, "p2", { type: "block", instanceId: mouseNg.instanceId }) === null, "マウスでブロック")
    assert(handleAction(sNg, "p2", { type: "pass" }) === null, "防御側パス")
    assert(handleAction(sNg, "p1", { type: "pass" }) === null, "攻撃側パス")
    let burstOfferedNg = false
    for (let i = 0; i < 10 && sNg.pendingChoice; i++) {
        const pc = sNg.pendingChoice
        if (pc.prompt.includes("バースト")) burstOfferedNg = true
        if (pc.kind === "card") {
            const idx = pc.cardIndices?.[0]
            if (idx === undefined) throw new Error("召喚候補がない")
            assert(handleAction(sNg, pc.pid, { type: "resolveChoice", cardIndex: idx }) === null, "ラビクリスタを選ぶ")
        } else if (pc.options && pc.options.length > 0) {
            const pick = pc.options.find((o) => o === "発動する" || o === "はい" || o.includes("ラビクリスタ") || o === "コア1個（Lv1）") ?? pc.options[0]
            if (pick === undefined) throw new Error("選択肢が空")
            if (pick === "コア1個（Lv1）") {
                assert(handleAction(sNg, pc.pid, { type: "resolveChoice", option: pick, paySources: [{ instanceId: mouseNg.instanceId, count: 1 }] }) === null, "破壊待機マウスのコア1個を払って0個にする")
            } else {
                assert(handleAction(sNg, pc.pid, { type: "resolveChoice", option: pick }) === null, `選択に答える（${pick}）`)
            }
        } else {
            throw new Error(`未処理の pendingChoice: ${JSON.stringify({ kind: pc.kind, prompt: pc.prompt, options: pc.options })}`)
        }
    }
    assert(sNg.log.some((line) => line.includes("丙の道化トラペイズマウスはコアがなくなり、消滅した。")), `消滅待機へ切り替わった（log=${sNg.log.slice(-6).join(" | ")}）`)
    assert(!burstOfferedNg && sNg.players.p2.burst === SOKOKIDAN && sNg.players.p2.hand.length === 0, `消滅待機へ変わったため破壊後バーストは発動しない（offered=${burstOfferedNg}, burst=${sNg.players.p2.burst}, hand=${sNg.players.p2.hand.length}）`)
}

console.log("=== ダークネスワイバーン（SD34-005-2）：合体中のアタックの間だけ色が無い ===")
{
    const s = game("sd34-005-colorless")
    const wyv = putSpirit(s, "p1", "SD34-005", 3)
    const brave = putSpirit(s, "p1", "BS13-052", 1)
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: wyv.instanceId }) === null, "イビルグライダーを合体させる")
    assert(instColors(wyv).length > 0, "アタックする前は色がある")
    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: wyv.instanceId }) === null, "合体したワイバーンでアタック")
    assert(instColors(wyv).length === 0, "合体中のアタックの間は色が無い")
}

console.log("✅ part1693 全テスト通過")
