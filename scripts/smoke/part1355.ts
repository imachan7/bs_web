// smoke パート1355（#1090：アタック時・ブロック時の効果を1つ解決するたびに集め直す。
// 先の効果で Lv が上がって新しく条件を満たした効果も残りと一緒に候補に入り、一度出た効果は
// 二度出ない。宣言時点でフィールドに無かったカードの効果は足さない）
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const ARK = "SD26-X01" // アルティメット・アーク（赤アルティメット・コスト7・Lv3/Lv4・Lv5【Uトリガー】『アタック時』）
const ZODIAC = "SD27-006" // 光導星剣ゾディアックソード（ブレイヴ・【合体中】『アタック時』相手のバーストを破棄することでコア2個）
const BELZE = "BS25-X04" // アルティメット・ベルゼビート（紫アルティメット・コスト8・Lv3【Uトリガー】『アタック時』トラッシュの紫スピリットを召喚できる）
const COUNT = "BS30-012" // ダークネス・カウント（紫スピリット・『召喚時』トラッシュの剣刃ブレイヴをすべて召喚できる）
const JAGUAR = "BSC19-033" // ジェット・ジャガー［1973］（Lv2『ブロック時』BP5000以下を疲労／Lv3『ブロック時』1体を疲労）
const GARUDA = "BSC19-039" // ガルーダ（ブレイヴ・【合体中】『ブロック時』BP+3000とコア1個）
const LAGUNA = "BS01-091" // 機人ラグーナ（Lv1 BP6000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ARK).name === "アルティメット・アーク" && getCard(ARK).type === "ultimate" && getCard(ARK).cost === 7, "ARKはコスト7のアルティメット")
    assert(getCard(ZODIAC).name === "光導星剣ゾディアックソード" && getCard(ZODIAC).type === "brave", "ZODIACはブレイヴ")
    assert(getCard(BELZE).name === "アルティメット・ベルゼビート" && getCard(BELZE).type === "ultimate" && getCard(BELZE).cost === 8, "BELZEはコスト8のアルティメット")
    assert(getCard(COUNT).name === "ダークネス・カウント" && getCard(COUNT).type === "spirit", "COUNTはスピリット")
    assert(getCard(JAGUAR).deckName === "ジェット・ジャガー［1973］" && getCard(JAGUAR).type === "spirit", "JAGUARはスピリット")
    assert(getCard(GARUDA).name === "ガルーダ" && getCard(GARUDA).type === "brave", "GARUDAはブレイヴ")
    assert(getCard(LAGUNA).name === "機人ラグーナ", "LAGUNAは機人ラグーナ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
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
    const field = s.players[pid].field
    if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string): void {
    const brave = createInstance(braveId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
}

console.log("=== アークLv3＋ゾディアックソード：コア2個でLv4になり、集め直しでUトリガーが出る（非対話） ===")
{
    const s = game("ark-recollect")
    const ark = put(s, "p1", ARK, 1) // Lv3
    combine(s, "p1", ark, ZODIAC)
    const victim = put(s, "p2", VANILLA)
    const bystander = put(s, "p2", VANILLA)
    s.players.p2.burst = VANILLA
    s.players.p2.burstSet = true
    const deckBefore = s.players.p2.deck.length
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: ark.instanceId }) === null, "アークでアタック")
    assert(s.players.p2.burst === null, "ゾディアックソードで相手のバーストが破棄された")
    assert(ark.cores === 3, `アークにコア2個が置かれてLv4（実際 ${ark.cores} 個）`)
    // Uトリガー：相手デッキの1枚目（コスト1）がアーク（コスト7）より低くヒットし、BP7000以下を破壊。
    // 集め直しが無いと宣言時点でLv3のためUトリガーは出ない
    const alive = s.players.p2.field.spirits.map((x) => x.instanceId)
    assert(alive.length === 1 && (alive[0] === victim.instanceId || alive[0] === bystander.instanceId), "Uトリガーで相手スピリット1体が破壊された")
    assert(s.players.p2.deck.length === deckBefore - 1, "Uトリガーは1回だけ（デッキは1枚だけ開いた）")
}

console.log("=== 相手のバーストが無ければコアが置かれず、Uトリガーは出ない ===")
{
    const s = game("ark-no-burst")
    const ark = put(s, "p1", ARK, 1) // Lv3
    combine(s, "p1", ark, ZODIAC)
    put(s, "p2", VANILLA)
    const deckBefore = s.players.p2.deck.length
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: ark.instanceId }) === null, "アークでアタック")
    assert(ark.cores === 1, "コストが払えずアークはLv3のまま")
    assert(s.players.p2.field.spirits.length === 1, "相手スピリットは破壊されない")
    assert(s.players.p2.deck.length === deckBefore, "Uトリガーは出ていない")
}

console.log("=== アークLv3＋ゾディアックソード：対話でも集め直しでUトリガーが候補に入る ===")
{
    const s = game("ark-recollect-interactive", true)
    const ark = put(s, "p1", ARK, 1) // Lv3
    combine(s, "p1", ark, ZODIAC)
    const victim = put(s, "p2", VANILLA)
    s.players.p2.burst = VANILLA
    s.players.p2.burstSet = true
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: ark.instanceId }) === null, "アークでアタック")
    // 選択待ちが出たら、対象は相手スピリット、順番・確認は先頭を選んで進める
    for (let i = 0; i < 10 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") {
            assert(pc.candidates.includes(victim.instanceId), "Uトリガーの破壊対象に相手スピリットが入る")
            assert(act(s, pc.pid, { type: "resolveChoice", instanceId: victim.instanceId }) === null, "破壊対象を選ぶ")
        } else if ((pc.options ?? []).length > 0) {
            assert(act(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }) === null, "確認・順番の先頭を選ぶ")
        } else {
            assert(act(s, pc.pid, { type: "resolveChoice" }) === null, "確認を進める")
        }
    }
    assert(ark.cores === 3, "アークにコア2個が置かれてLv4")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === victim.instanceId), "Uトリガーで相手スピリットが破壊された")
}

console.log("=== ブロック時：ガルーダのコア1個でジャガーがLv3になり、集め直しでLv3『ブロック時』が出る ===")
{
    const s = game("jaguar-recollect", true)
    const attacker = put(s, "p1", VANILLA)
    const small = put(s, "p1", VANILLA) // BP1000（Lv2『ブロック時』の対象）
    const big = put(s, "p1", LAGUNA) // BP6000（Lv3『ブロック時』でしか疲労させられない）
    const jaguar = put(s, "p2", JAGUAR, 2) // Lv2
    combine(s, "p2", jaguar, GARUDA)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    assert(act(s, "p2", { type: "pass" }) === null, "フラッシュ①防御側パス")
    assert(act(s, "p1", { type: "pass" }) === null, "フラッシュ①攻撃側パス")
    assert(act(s, "p2", { type: "block", instanceId: jaguar.instanceId }) === null, "ジャガーでブロック")
    // 順番はジャガー（Lv2『ブロック時』）→ガルーダ（コア1個→Lv3）。ガルーダの解決後に
    // 集め直しでジャガーのLv3『ブロック時』が候補に足され、BP6000のラグーナを疲労させられる。
    // 集め直しが無いとLv2の効果しか出ない
    for (let i = 0; i < 12 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.triggerOrder !== undefined) {
            const garudaOption = (pc.options ?? []).find((o) => o.includes("ガルーダ"))
            const jaguarOption = (pc.options ?? []).find((o) => o.includes("ジェット・ジャガー"))
            const pick = jaguarOption ?? garudaOption ?? pc.options![0]
            assert(act(s, pc.pid, { type: "resolveChoice", option: pick! }) === null, "解決順を選ぶ")
        } else if (pc.kind === "target") {
            const pick = pc.candidates.includes(big.instanceId) ? big.instanceId : small.instanceId
            assert(pc.candidates.includes(pick), "疲労させる対象が候補に入る")
            assert(act(s, pc.pid, { type: "resolveChoice", instanceId: pick }) === null, "疲労させる対象を選ぶ")
        } else if ((pc.options ?? []).length > 0) {
            assert(act(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }) === null, "確認の先頭を選ぶ")
        } else {
            assert(act(s, pc.pid, { type: "resolveChoice" }) === null, "確認を進める")
        }
    }
    assert(jaguar.cores === 3, `ガルーダでジャガーにコア1個が置かれてLv3（実際 ${jaguar.cores} 個）`)
    assert(big.isRested, "集め直しで出たLv3『ブロック時』でBP6000のラグーナが疲労した")
    assert(small.isRested, "Lv2『ブロック時』でBP1000のスピリットも疲労した")
}

console.log("=== 宣言後に直接合体したブレイヴの『アタック時』は出ない ===")
{
    // ベルゼビートのUトリガーでダークネス・カウントを召喚し、その『召喚時』で
    // ゾディアックソードを召喚してベルゼビートに直接合体させる。ゾディアックソードは
    // アタック宣言時点でフィールドに無かったので、その『アタック時』は出ない
    const s = game("belze-direct-combine", true)
    const belze = put(s, "p1", BELZE, 1) // Lv3
    s.players.p1.trashCards = [COUNT, ZODIAC]
    s.players.p2.burst = VANILLA
    s.players.p2.burstSet = true
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: belze.instanceId }) === null, "ベルゼビートでアタック")
    // 置くコア・発動確認・召喚するカード・合体先（ベルゼビート）を選んで進める
    for (let i = 0; i < 12 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "card") {
            const idx = (pc.cardIndices ?? []).find((j) => s.players.p1.trashCards[j] === ZODIAC) ?? pc.cardIndices?.[0]
            assert(idx !== undefined, "召喚するカードの候補がある")
            assert(act(s, pc.pid, { type: "resolveChoice", cardIndex: idx! }) === null, "ゾディアックソードを選ぶ")
        } else if (pc.kind === "target") {
            assert(pc.candidates.includes(belze.instanceId), "合体先にベルゼビートが入る")
            assert(act(s, pc.pid, { type: "resolveChoice", instanceId: belze.instanceId }) === null, "ベルゼビートに合体させる")
        } else if ((pc.options ?? []).length > 0) {
            assert(act(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }) === null, "確認の先頭を選ぶ")
        } else {
            assert(act(s, pc.pid, { type: "resolveChoice" }) === null, "確認を進める")
        }
    }
    const combined = s.players.p1.field.combinedBraves.some((x) => x.cardId === ZODIAC)
    assert(combined, "ゾディアックソードが直接合体した")
    assert(s.players.p2.burst === VANILLA, "直接合体したゾディアックソードの『アタック時』は出ず、相手のバーストは残る")
    assert(belze.cores === 1, "コアも置かれない")
}

console.log("すべてのチェックに合格しました 🎉（part1355）")
