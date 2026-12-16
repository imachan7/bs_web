// smoke パート1488（PROMO15 u10：F15 simultaneous のメンバーごとの drawPerDestroyed と u10 の5枚）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const PX06 = "PX15-06" // 戦国超龍 磁威駆武流無・乃刃（赤・コスト8・主君・Lv1:8000/Lv2:13000）
const PX07 = "PX15-07" // 獅龍王レオン・ハウル（赤・コスト8・Lv1:5000/Lv2:7000）
const PX08 = "PX15-08" // ［戦国舞姫］フォンニーナ（黄・コスト8・詩姫・アブソリューツ）
const SD01 = "SD29-CP01" // アシガルラプター（赤・コスト2・Lv1:2000）
const SD02 = "SD29-CP02" // ムシャモサウルス（赤・コスト3・Lv1:3000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・Lv1:1000）
const NOVA = "BS09-X35" // 超神星龍ジークヴルム・ノヴァ（赤・コスト8・Lv2(3コア):10000）
const ARMOR = "BS24-035" // ガーネットドラゴン（白・Lv2(2コア):4000・重装甲:赤/紫/白/青）
const ULT6000 = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3(1コア):6000）
const KAGEMUSHA = "BS32-031" // 機巧武者S23（白・コスト3・Lv1:5000・影武者）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(PX06).name === "戦国超龍 磁威駆武流無・乃刃" && getCard(PX06).cost === 8, "PX06は戦国超龍 磁威駆武流無・乃刃")
    assert(getCard(PX07).name === "獅龍王レオン・ハウル" && getCard(PX07).cost === 8, "PX07は獅龍王レオン・ハウル")
    assert(getCard(PX08).name === "［戦国舞姫］フォンニーナ" && getCard(PX08).team?.includes("アブソリューツ") === true, "PX08はフォンニーナ・チームアブソリューツ")
    assert(getCard(SD01).name === "アシガルラプター" && getCard(SD01).cost === 2, "SD01はアシガルラプター")
    assert(getCard(SD02).name === "ムシャモサウルス" && getCard(SD02).cost === 3, "SD02はムシャモサウルス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(NOVA).name === "超神星龍ジークヴルム・ノヴァ", "NOVAはジークヴルム・ノヴァ")
    assert(getCard(ARMOR).name === "ガーネットドラゴン", "ARMORはガーネットドラゴン")
    assert(getCard(ULT6000).name === "アルティメット・ドラグサウルス" && getCard(ULT6000).type === "ultimate", "ULT6000はアルティメット")
    assert(getCard(KAGEMUSHA).name === "機巧武者S23", "KAGEMUSHAは機巧武者S23")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const card = getCard(cardId)
    if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F15 動く：PX15-07 ソウルコア使用召喚で前半2体＋後半1体を同時破壊し合計3枚ドロー（Q18516） ===")
{
    const s = game("f15-basic")
    put(s, "p1", VANILLA, 1) // 自分 BP1000（前半対象）
    put(s, "p2", VANILLA, 1) // 相手 BP1000（前半対象）
    put(s, "p2", NOVA, 3) // 相手 BP10000（後半対象）
    s.players.p1.hand = [PX07]
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, paySoulCoreFromReserve: true })
    assert(s.players.p1.field.spirits.length === 1 && s.players.p1.field.spirits[0]!.cardId === PX07, "PX07自身は残り自分のBP1000は破壊される")
    assert(s.players.p2.field.spirits.length === 0, "相手のBP1000とBP10000が両方破壊される")
    assert(s.players.p1.hand.length === handBefore - 1 + 3, `前半2体分+後半1枚=3枚ドロー（実際: ${s.players.p1.hand.length}）`)
}

console.log("=== 2. F15 動く（対話あり）：後半の対象を選んで再開し合計3枚ドロー ===")
{
    const s = game("f15-interactive", true)
    put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    const n1 = put(s, "p2", NOVA, 3)
    const n2 = put(s, "p2", NOVA, 3)
    s.players.p1.hand = [PX07]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, paySoulCoreFromReserve: true })
    assert(s.pendingChoice !== null, "後半のBP30000以下対象選択で中断する")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: n2.instanceId })
    assert(s.pendingChoice === null, "選択後に再開して完了する")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === n1.instanceId, "選んだn2が破壊されn1が残る")
    assert(s.players.p1.hand.length === 3, `対話再開後も前半2+後半1=3枚ドロー（実際: ${s.players.p1.hand.length}）`)
}

console.log("=== 3. F15 動く：前半対象に破壊耐性持ちが混ざった場合は実際に破壊できた体数だけ数える ===")
{
    const s = game("f15-armor")
    put(s, "p2", VANILLA, 1) // BP1000（破壊される）
    put(s, "p2", ARMOR, 2) // ガーネットドラゴン Lv2 BP4000（重装甲:赤で破壊されない）
    put(s, "p2", NOVA, 3) // BP10000（後半対象）
    s.players.p1.hand = [PX07]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, paySoulCoreFromReserve: true })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === ARMOR, "重装甲:赤は破壊されず場に残る")
    assert(s.players.p1.hand.length === 2, `前半1体(耐性で残った分は数えない)+後半1枚=2枚ドロー（実際: ${s.players.p1.hand.length}）`)
}

console.log("=== 4. F15 動く：【影武者】で付け替えられたら付け替え先1体分を引く ===")
{
    const s = game("f15-kagemusha", true)
    const oppLow = put(s, "p2", VANILLA, 1)
    s.players.p2.soulCore = { zone: "instance", instanceId: oppLow.instanceId }
    put(s, "p2", NOVA, 3)
    s.players.p2.hand = [KAGEMUSHA]
    s.players.p1.hand = [PX07]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, paySoulCoreFromReserve: true })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "相手側に【影武者】の確認が出る")
    const opt = s.pendingChoice!.options![0]!
    handleAction(s, "p2", { type: "resolveChoice", option: opt })
    while (s.pendingChoice !== null) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        else if (pc.candidates.length > 0) handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else handleAction(s, pc.pid, { type: "resolveChoice" })
    }
    assert(s.pendingChoice === null, "影武者解決後に再開して完了する")
    assert(s.players.p2.field.spirits.length === 2, "元の2体は残り、付け替え先の機巧武者S23だけが破壊される")
    assert(s.players.p1.hand.length === 2, `付け替え先1体分+後半1枚=2枚ドロー（実際: ${s.players.p1.hand.length}）`)
}

console.log("=== 5. F15 動かない：ソウルコア未使用では後半不発・アルティメットは前半対象外・後半0体でも1枚ドロー（Q18515） ===")
{
    const s = game("f15-no-soulcore")
    put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", NOVA, 3)
    put(s, "p2", ULT6000, 1)
    s.players.p1.hand = [PX07]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === NOVA, "ソウルコア未使用なのでBP10000は残る")
    assert(s.players.p2.field.ultimates.length === 1, "BP6000のアルティメットは前半の対象外")
    assert(s.players.p1.hand.length === 2, `前半2体分のみ2枚ドロー（実際: ${s.players.p1.hand.length}）`)

    const s2 = game("f15-q18515")
    s2.players.p1.hand = [PX07]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1, paySoulCoreFromReserve: true })
    assert(s2.players.p1.hand.length === 1, `破壊対象0体でもソウルコア使用なら後半1枚ドロー（実際: ${s2.players.p1.hand.length}）`)
}

console.log("=== 6. PX15-06：召喚時（主君コア全トラッシュ→ライフ5）・アタック時（BP合計10000＋ブロック強制・重装甲赤） ===")
{
    const s = game("px06-summon")
    s.players.p1.life = 3
    const allyLord = put(s, "p1", PX06, 2)
    s.players.p1.soulCore = { zone: "instance", instanceId: allyLord.instanceId }
    s.players.p1.hand = [PX06]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.field.spirits.length === 1, "別個体の主君のコアすべてをトラッシュに置いて消滅する")
    const soulZone: string | undefined = s.players.p1.soulCore?.zone
    assert(soulZone === "trash", "置かれていたソウルコアもトラッシュへ行く")
    assert(s.players.p1.life === 5, `ライフが5になるようにボイドから置かれる（実際: ${s.players.p1.life}）`)

    // 自身しかいないときは選べない（不発）
    const sNoTarget = game("px06-self-only")
    sNoTarget.players.p1.life = 3
    sNoTarget.players.p1.hand = [PX06]
    handleAction(sNoTarget, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sNoTarget.players.p1.life === 3 && sNoTarget.players.p1.field.spirits.length === 1, "自身だけは選べずライフは増えない")

    // Lv2 アタック時：重装甲：赤のみの相手にはブロック強制が効かない
    const sAtk = game("px06-armor")
    const atk = put(sAtk, "p1", PX06, 3)
    put(sAtk, "p2", ARMOR, 2) // Lv2 重装甲:赤
    handleAction(sAtk, "p1", { type: "nextPhase" })
    handleAction(sAtk, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(sAtk, "p2", { type: "pass" })
    handleAction(sAtk, "p1", { type: "pass" })
    const res = handleAction(sAtk, "p2", { type: "takeLife" })
    assert(res === null && sAtk.players.p2.life === 3, "相手すべてが重装甲:赤ならブロックせずライフで受けられる")
}

console.log("=== 7. PX15-08：詩姫アタック時疲労（アルティメット対象外）・ライフ減少時トラッシュ ===")
{
    const s = game("px08")
    const fon = put(s, "p1", PX08, 3) // Lv2
    const oppSp = put(s, "p2", VANILLA, 1)
    const oppUlt = put(s, "p2", ULT6000, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: fon.instanceId })
    assert(oppSp.isRested === true && oppUlt.isRested === false, "相手スピリットを疲労させ、アルティメットは疲労させない")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const trashBefore = s.players.p2.trashCores
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 3 && s.players.p2.trashCores === trashBefore + 1, "アタックでライフ減少後、さらに相手のライフ1個がトラッシュへ")
}

console.log("=== 8. SD29-CP01・SD29-CP02：ソウルコアあり／なしのアタック時ドローとBP+2000 ===")
{
    const s1 = game("sd01-with-sc")
    const sp1 = put(s1, "p1", SD01, 1)
    s1.players.p1.soulCore = { zone: "instance", instanceId: sp1.instanceId }
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: sp1.instanceId })
    assert(s1.players.p1.hand.length === 1, "SD29-CP01：ソウルコアありでアタック時1枚ドロー")

    const s1b = game("sd01-no-sc")
    const sp1b = put(s1b, "p1", SD01, 1)
    handleAction(s1b, "p1", { type: "nextPhase" })
    handleAction(s1b, "p1", { type: "attack", instanceId: sp1b.instanceId })
    assert(s1b.players.p1.hand.length === 0, "SD29-CP01：ソウルコアなしでは引かない")

    const s2 = game("sd02")
    const sp2 = put(s2, "p1", SD02, 1)
    s2.players.p1.soulCore = { zone: "instance", instanceId: sp2.instanceId }
    assert(effectiveBp(s2, "p1", sp2) === 3000, "SD29-CP02：アタックしていない間はBP+2000されない")
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId })
    assert(s2.players.p1.hand.length === 1, "SD29-CP02：アタック時1枚ドロー")
    assert(effectiveBp(s2, "p1", sp2) === 5000, "SD29-CP02：ソウルコアありでアタック中はBP+2000")
}

console.log("すべてのチェックに合格しました 🎉（part1488）")
