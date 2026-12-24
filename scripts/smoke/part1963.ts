// smoke パート1954（BSC31 u01：001・004・006・009〜016 の11枚。処理順は docs/design/BSC31_PLAN.md）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { hasGlobalConstraint } from "../../shared/rules"

const RED1 = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const PRIV = "BSC16-001" // ラン・ブレイセア（黄・コスト0・詩姫/私服）
const PRIV2 = "BSC16-003" // ラビィ・ダーリン（黄・コスト1・詩姫/私服）
const SONG = "BSC28-055" // ロマンティックフライト（黄・コスト2・歌マジック）
const NEXUS = "BS29-070" // リズミック音楽堂（黄・ネクサス）
const ULT = "BS40-XX02" // 邪神皇デスピアズ・ゾーク（アルティメット・コスト9）

function game(seed: string, phase: "main" | "attack" = "main", turnPlayer: PlayerId = "p1", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.phase = phase
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 20
        p.hand = []
        p.trashCards = []
        p.trashCores = 0
        p.deck = Array.from({ length: 40 }, () => RED1)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn - 1, cores)
    inst.isRested = rested
    const f = s.players[pid].field
    const t = getCard(cardId).type
    if (t === "ultimate") f.ultimates.push(inst)
    else if (t === "nexus") f.nexuses.push(inst)
    else if (t === "magic") f.magics.push(inst)
    else f.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, pid: PlayerId, hostId: string, cores: number, braveId: string) {
    const host = put(s, pid, hostId, cores)
    attachBrave(s, pid, host, createInstance(braveId, s.turn - 1, 0))
    refreshLevelAsOverrides(s)
    return host
}

const onField = (s: GameState, pid: PlayerId, inst: { instanceId: string }) =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].some((x) => x.instanceId === inst.instanceId)
const hasCard = (s: GameState, pid: PlayerId, cardId: string) => s.players[pid].field.spirits.some((x) => x.cardId === cardId)
const fieldCards = (s: GameState, pid: PlayerId) => s.players[pid].field.spirits.map((x) => x.cardId)

function ok(err: string | null, label: string) {
    assert(err === null, `${label}${err === null ? "" : `（${err}）`}`)
}

function closeFlash(s: GameState) {
    for (let i = 0; i < 8 && s.isFlashTiming && !s.pendingChoice; i++) handleAction(s, s.priorityPlayer, { type: "pass" })
}

function answer(s: GameState, pid: PlayerId, a: { option?: string; instanceId?: string; cardIndex?: number }) {
    const pc = s.pendingChoice
    assert(pc?.pid === pid, `${pid} の選択待ち（${pc?.prompt ?? "なし"}）`)
    const option = a.option !== undefined ? pc?.options?.find((o) => o.includes(a.option!)) ?? a.option : undefined
    ok(handleAction(s, pid, { type: "resolveChoice", ...a, ...(option !== undefined ? { option } : {}) }), `選択に答える：${JSON.stringify(a)}`)
}

function settle(s: GameState, label: string) {
    for (let i = 0; i < 16 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") ok(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }), `${label}: 選択（${pc.prompt}）`)
        else if (pc.kind === "target") ok(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }), `${label}: 対象選択`)
        else if (pc.kind === "card") ok(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }), `${label}: カード選択`)
        else ok(handleAction(s, pc.pid, { type: "resolveChoice" }), `${label}: 選択を終える`)
    }
    assert(s.pendingChoice === null, `${label}: 選択待ちが残らない`)
}

// 順番選択（orderPick）が出るまで、それ以外の選択を先頭で答えて進める
function settleUntilOrder(s: GameState, label: string) {
    for (let i = 0; i < 16 && s.pendingChoice && !s.pendingChoice.orderPick; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") ok(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }), `${label}: 選択（${pc.prompt}）`)
        else if (pc.kind === "target") ok(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }), `${label}: 対象選択`)
        else if (pc.kind === "card") ok(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }), `${label}: カード選択`)
        else ok(handleAction(s, pc.pid, { type: "resolveChoice" }), `${label}: 選択を終える`)
    }
}

function summon(s: GameState, pid: PlayerId, cardId: string, label: string) {
    s.players[pid].hand = [cardId, ...s.players[pid].hand]
    ok(act(s, pid, { type: "summon", handIndex: 0 }), label)
}

function attack(s: GameState, pid: PlayerId, inst: { instanceId: string }, label: string) {
    ok(act(s, pid, { type: "attack", instanceId: inst.instanceId }), label)
}

const oppDestroys = (s: GameState, victim: { instanceId: string }) =>
    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
const ownDestroys = (s: GameState, victim: { instanceId: string }) =>
    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })

function premise(rows: [string, string, string, number][]) {
    console.log("=== 前提: カードの機械確認 ===")
    for (const [id, name, type, cost] of rows) {
        const c = getCard(id)
        assert(c.name === name && c.type === type && c.cost === cost, `${id} は ${name}（${type}・コスト${cost}）`)
    }
    assert(getCard(RED1).name === "ロクケラトプス" && getCard(PRIV).family.includes("私服") && getCard(SONG).type === "magic", "補助カードの確認")
}

premise([
    ["BSC31-018", "［水晶の歌姫］アメディス・ソーニャック", "spirit", 7],
    ["BSC31-020", "［歌姫大公］タウリース・キング", "spirit", 8],
    ["BSC31-021", "［夏休み］ソニア・A・ワスプ", "spirit", 1],
    ["BSC31-022", "［夏休み］ジャンヌ・ドラニエス", "spirit", 3],
    ["BSC31-023", "［夏休み］ネイ・ランテイル", "spirit", 3],
    ["BSC31-025", "［学園制服］ムドゥーニャ", "spirit", 3],
    ["BSC31-026", "［学園制服］レイヤ・クワトロ", "spirit", 3],
    ["BSC31-027", "［学園制服］マイ・アスカ", "spirit", 8],
    ["BSC31-028", "［学園制服］マグノリリア・マイザー", "spirit", 4],
    ["BSC31-029", "［学園の四魔女］マグノリリア・マイザー", "spirit", 8],
    ["BSC31-030", "［学園制服］ルーナ・ヴァンディル", "spirit", 4],
    ["BSC31-031", "［学園の四魔女］ルーナ・ヴァンディル", "spirit", 6],
    ["BSC31-032", "［学園制服］イルマ・イマージュ", "spirit", 4],
])

console.log("=== 018 アメディス・ソーニャック ===")
{
    const s = game("018-summon")
    const opp = put(s, "p2", RED1, 2)
    s.players.p1.hand = ["BSC31-X04"]
    summon(s, "p1", "BSC31-018", "018を召喚")
    assert(hasCard(s, "p1", "BSC31-X04") && s.players.p1.hand.length === 2, "018-e1: ダブルビビッドを召喚し2枚ドロー")
    assert(opp.cores === 1, "018-e1: 相手スピリットのコア1個をリザーブへ")
    const s2 = game("018-no-hand")
    const opp2 = put(s2, "p2", RED1, 2)
    summon(s2, "p1", "BSC31-018", "018を召喚2")
    assert(s2.players.p1.hand.length === 0 && opp2.cores === 2, "018-e1: 召喚しなければドローもコア除去もない")
}
{
    const s = game("018-attack", "attack")
    const me = put(s, "p1", "BSC31-018", 2)
    put(s, "p1", "BSC31-025", 1)
    const a = put(s, "p2", RED1, 2)
    const b = put(s, "p2", RED1, 2)
    attack(s, "p1", me, "018 Lv2でアタック")
    assert(a.cores + b.cores === 2, "018-e2: 衣装2体ぶん相手のコア2個をリザーブへ")
}

console.log("=== 020 タウリース・キング ===")
{
    const s = game("020-summon")
    put(s, "p1", "BSC31-037", 1)
    put(s, "p1", "BSC31-041", 1)
    summon(s, "p1", "BSC31-020", "020を召喚")
    const me = s.players.p1.field.spirits.find((x) => x.cardId === "BSC31-020")!
    assert(me.cores === 3, "020-e1: フレンド持ち2体ぶんボイドからコア2個")
    const s2 = game("020-no-friend")
    summon(s2, "p1", "BSC31-020", "020を召喚2")
    assert(s2.players.p1.field.spirits[0]!.cores === 1, "020-e1: フレンド持ちがいなければ増えない")
}
{
    const s = game("020-win", "attack")
    const me = put(s, "p1", "BSC31-020", 2)
    const blk = put(s, "p2", RED1, 1)
    const reserveBefore = s.players.p2.reserve
    attack(s, "p1", me, "020 Lv2でアタック")
    closeFlash(s)
    ok(act(s, "p2", { type: "block", instanceId: blk.instanceId }), "ブロック")
    closeFlash(s)
    assert(!onField(s, "p2", blk) && s.players.p2.life === 4 && s.players.p2.reserve === reserveBefore + 2, "020-e2: BP勝ちで相手ライフのコアをリザーブへ")
    assert(!me.isRested, "020-e2: 自身は回復")
}

console.log("=== 021 ソニア・A・ワスプ ===")
{
    const s = game("021-flash", "attack")
    const atk = put(s, "p1", PRIV, 1)
    attack(s, "p1", atk, "私服でアタック")
    ok(act(s, "p2", { type: "pass" }), "相手が見送る")
    s.players.p1.hand = ["BSC31-021"]
    const reserveBefore = s.players.p1.reserve
    ok(act(s, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BSC31-021-e1" }, handIndex: 0, cores: 1 }), "021-e1: フラッシュ召喚")
    assert(hasCard(s, "p1", "BSC31-021") && s.players.p1.reserve === reserveBefore - 2, "021-e1: コストとコアはリザーブから")
    const s2 = game("021-no-priv", "attack")
    const atk2 = put(s2, "p1", RED1, 1)
    attack(s2, "p1", atk2, "私服以外でアタック")
    ok(act(s2, "p2", { type: "pass" }), "相手が見送る2")
    s2.players.p1.hand = ["BSC31-021"]
    assert(act(s2, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BSC31-021-e1" }, handIndex: 0, cores: 1 }) !== null, "021-e1: 私服がいなければフラッシュ召喚できない")
}
{
    const s = game("021-aura", "attack")
    const me = put(s, "p1", "BSC31-021", 2)
    put(s, "p1", SONG, 0)
    put(s, "p1", "BSC31-055", 0)
    assert(effectiveBp(s, "p1", me) === 4000, "021-e2: 歌マジック2枚でBP+2000")
    const s2 = game("021-aura-main", "main")
    const me2 = put(s2, "p1", "BSC31-021", 2)
    put(s2, "p1", SONG, 0)
    assert(effectiveBp(s2, "p1", me2) === 2000, "021-e2: メインステップでは上がらない")
}

console.log("=== 022 ジャンヌ・ドラニエス ===")
{
    const s = game("022-partner", "attack")
    const atk = put(s, "p1", "BSC31-004", 2)
    put(s, "p1", "BSC31-022", 1)
    s.players.p1.hand = ["BSC23-010"]
    attack(s, "p1", atk, "004でアタックし022を並べる")
    assert(hasCard(s, "p1", "BSC23-010") && !hasCard(s, "p1", "BSC31-004"), "022-e1: アタッカーを戻してレイ・オーバを召喚")
    assert(s.players.p1.deck.at(-1) === "BSC31-004", "022-e1: アタッカーはデッキの下")
}
{
    const s = game("022-destroy")
    const me = put(s, "p1", "BSC31-022", 3)
    s.players.p1.hand = ["BSC31-022"]
    oppDestroys(s, me)
    assert(hasCard(s, "p1", "BSC31-022"), "022-e2: 相手による破壊で同名を召喚できる")
    const s2 = game("022-destroy-own")
    const me2 = put(s2, "p1", "BSC31-022", 3)
    s2.players.p1.hand = ["BSC31-022"]
    ownDestroys(s2, me2)
    assert(!hasCard(s2, "p1", "BSC31-022"), "022-e2: 自分の効果の破壊では召喚しない")
}

console.log("=== 023 ネイ・ランテイル ===")
{
    const s = game("023-partner", "attack")
    const atk = put(s, "p1", "BSC31-004", 2)
    put(s, "p1", "BSC31-023", 1)
    s.players.p1.trashCards = [PRIV]
    attack(s, "p1", atk, "004でアタックし023を並べる")
    assert(s.players.p1.hand.includes(PRIV) && !s.players.p1.trashCards.includes(PRIV), "023-e1: トラッシュの私服を手札へ")
}
{
    const s = game("023-destroy")
    const me = put(s, "p1", "BSC31-023", 3)
    s.players.p1.hand = ["BSC31-023"]
    oppDestroys(s, me)
    assert(hasCard(s, "p1", "BSC31-023"), "023-e2: 相手による破壊で同名を召喚できる")
    const s2 = game("023-destroy-lv1")
    const me2 = put(s2, "p1", "BSC31-023", 1)
    s2.players.p1.hand = ["BSC31-023"]
    oppDestroys(s2, me2)
    assert(!hasCard(s2, "p1", "BSC31-023"), "023-e2: Lv1では召喚しない")
}

console.log("=== 025 ムドゥーニャ ===")
{
    const s = game("025-attack", "attack")
    const me = put(s, "p1", "BSC31-025", 1)
    s.players.p1.hand = [SONG]
    attack(s, "p1", me, "025でアタック")
    assert(s.players.p1.field.magics.some((x) => x.cardId === SONG) && s.players.p1.hand.length === 1, "025-e1: 歌マジックをフィールドに置いてドロー")
    const s2 = game("025-no-song", "attack")
    const me2 = put(s2, "p1", "BSC31-025", 1)
    attack(s2, "p1", me2, "025でアタック2")
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.field.magics.length === 0, "025-e1: 歌マジックが無ければ払えない")
}
{
    const s = game("025-block", "attack", "p2")
    const me = put(s, "p1", "BSC31-025", 1)
    s.players.p1.hand = [SONG]
    const atk = put(s, "p2", "BS02-074", 1)
    attack(s, "p2", atk, "相手がアタック")
    closeFlash(s)
    ok(act(s, "p1", { type: "block", instanceId: me.instanceId }), "025でブロック")
    assert(s.players.p1.field.magics.some((x) => x.cardId === SONG) && s.players.p1.hand.length === 1, "025-e2: ブロック時も歌を置いてドロー")
}
{
    const s = game("025-guard", "attack", "p2")
    put(s, "p1", "BSC31-025", 2)
    const atk = put(s, "p2", RED1, 1)
    attack(s, "p2", atk, "コア1個でアタック")
    closeFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(s.players.p1.life === 5, "025-e3: コア1個のアタックではライフが減らない")
    const s2 = game("025-guard-2", "attack", "p2")
    put(s2, "p1", "BSC31-025", 2)
    const atk2 = put(s2, "p2", RED1, 2)
    attack(s2, "p2", atk2, "コア2個でアタック")
    closeFlash(s2)
    takeLifeAndResolve(s2, "p1")
    assert(s2.players.p1.life === 4, "025-e3: コア2個では減る")
}

console.log("=== 026 レイヤ・クワトロ ===")
{
    const s = game("026-destroy")
    const me = put(s, "p1", "BSC31-026", 1)
    s.players.p1.deck = ["BSC18-028", ...s.players.p1.deck]
    oppDestroys(s, me)
    assert(hasCard(s, "p1", "BSC18-028"), "026-e1: トワイライトゴシックを無償召喚")
    const s2 = game("026-miss")
    const me2 = put(s2, "p1", "BSC31-026", 1)
    oppDestroys(s2, me2)
    assert(s2.players.p1.trashCards.includes(RED1) && fieldCards(s2, "p1").length === 0, "026-e1: チーム外は破棄")
    const s3 = game("026-own")
    const me3 = put(s3, "p1", "BSC31-026", 1)
    s3.players.p1.deck = ["BSC18-028", ...s3.players.p1.deck]
    ownDestroys(s3, me3)
    assert(!hasCard(s3, "p1", "BSC18-028"), "026-e1: 自分の効果の破壊では発揮しない")
}

console.log("=== 027 マイ・アスカ ===")
{
    const s = game("027-friend", "attack")
    const me = put(s, "p1", "BSC31-027", 3)
    s.players.p1.deck = ["BSC16-016", ...s.players.p1.deck]
    attack(s, "p1", me, "027 Lv2でアタック")
    const got = s.players.p1.field.spirits.find((x) => x.cardId === "BSC16-016")
    assert(got !== undefined && got.isRested, "027-e1: コスト4の詩姫を疲労召喚")
    assert(!me.isRested, "027-e2: フレンドで召喚したので自身は回復")
    const s2 = game("027-miss", "attack")
    const me2 = put(s2, "p1", "BSC31-027", 3)
    s2.players.p1.deck = [PRIV, ...s2.players.p1.deck]
    attack(s2, "p1", me2, "027 Lv2でアタック2")
    assert(s2.players.p1.trashCards.includes(PRIV) && me2.isRested, "027-e1/e2: コスト0は破棄され回復しない")
}

console.log("=== 028 マグノリリア・マイザー ===")
{
    const s = game("028-summon")
    const opp = put(s, "p2", RED1, 3)
    s.players.p2.deck = [RED1, PRIV2, "BSC31-020", ...s.players.p2.deck]
    summon(s, "p1", "BSC31-028", "028を召喚")
    assert(opp.cores === 1, "028-e1: コスト3以下2枚ぶん相手のコア2個をリザーブへ")
    assert(s.players.p2.deck.slice(-3).includes("BSC31-020"), "028-e1: オープンしたカードはデッキの下へ")
}
{
    const s = game("028-order", "main", "p1", true)
    const opp = put(s, "p2", RED1, 3)
    const top = [RED1, PRIV2, "BSC31-020"]
    s.players.p2.deck = [...top, ...s.players.p2.deck]
    summon(s, "p1", "BSC31-028", "028を召喚（対話）")
    settleUntilOrder(s, "028-order")
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.orderPick?.cardIds.join() === top.join(), "028-e1: 戻す順番は相手が決める")
    assert(act(s, "p1", { type: "resolveChoice", order: ["2", "1", "0"] }) !== null, "028-e1: 使用者は順番を決められない")
    ok(act(s, "p2", { type: "resolveChoice", order: ["2", "1", "0"] }), "相手が順番を答える")
    assert(s.pendingChoice === null && opp.cores === 1 && s.players.p2.deck.slice(-3).join() === [...top].reverse().join(), "028-e1: 相手が決めた順でデッキの下へ戻り、処理が再開して終わる")
}
{
    const s = game("028-destroy")
    const me = put(s, "p1", "BSC31-028", 3)
    s.players.p1.hand = ["BSC31-029"]
    oppDestroys(s, me)
    assert(hasCard(s, "p1", "BSC31-029"), "028-e2: 四魔女を召喚できる")
}

console.log("=== 029 学園の四魔女マグノリリア ===")
{
    const s = game("029-summon")
    const opp = put(s, "p2", RED1, 3)
    summon(s, "p1", "BSC31-029", "029を召喚")
    assert(opp.cores === 1, "029-e1: 相手1体のコア2個をリザーブへ")
}
{
    const s = game("029-attack", "attack")
    const me = put(s, "p1", "BSC31-029", 3)
    for (let i = 0; i < 5; i++) put(s, "p1", SONG, 0)
    s.players.p2.hand = [RED1, RED1, RED1]
    s.players.p2.deck = [RED1, PRIV2, "BSC31-020", ...s.players.p2.deck]
    attack(s, "p1", me, "029 Lv3でアタック")
    assert(s.players.p2.hand.length === 1, "029-e2: コスト5以下2枚ぶん相手の手札2枚を破棄")
    const s2 = game("029-attack-few", "attack")
    const me2 = put(s2, "p1", "BSC31-029", 3)
    for (let i = 0; i < 4; i++) put(s2, "p1", SONG, 0)
    s2.players.p2.hand = [RED1]
    attack(s2, "p1", me2, "029 Lv3でアタック2")
    assert(s2.players.p2.hand.length === 1, "029-e2: 歌4枚では発揮しない")
}
{
    const s = game("029-order", "attack", "p1", true)
    const me = put(s, "p1", "BSC31-029", 3)
    for (let i = 0; i < 5; i++) put(s, "p1", SONG, 0)
    s.players.p2.hand = [RED1, RED1, RED1]
    const top = [RED1, PRIV2, "BSC31-020"]
    s.players.p2.deck = [...top, ...s.players.p2.deck]
    attack(s, "p1", me, "029 Lv3でアタック（対話）")
    settleUntilOrder(s, "029-order")
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.orderPick?.cardIds.join() === top.join(), "029-e2: 戻す順番は相手が決める")
    ok(act(s, "p2", { type: "resolveChoice", order: ["2", "1", "0"] }), "相手が順番を答える")
    assert(s.pendingChoice === null && s.players.p2.hand.length === 1 && s.players.p2.deck.slice(-3).join() === [...top].reverse().join(), "029-e2: 相手が決めた順でデッキの下へ戻り、処理が再開して終わる")
}

console.log("=== 030 ルーナ・ヴァンディル ===")
{
    const s = game("030-summon")
    s.players.p1.deck = ["BSC31-032", "BSC31-030", RED1, PRIV, ...s.players.p1.deck]
    summon(s, "p1", "BSC31-030", "030を召喚")
    assert(s.players.p1.hand.includes("BSC31-032") && s.players.p1.hand.includes("BSC31-030"), "030-e1: 指定名を全部手札へ")
    assert(s.players.p1.trashCards.includes(RED1) && s.players.p1.trashCards.includes(PRIV), "030-e1: 残りは破棄")
}
{
    const s = game("030-destroy")
    const me = put(s, "p1", "BSC31-030", 3)
    s.players.p1.hand = ["BSC31-031"]
    oppDestroys(s, me)
    assert(hasCard(s, "p1", "BSC31-031"), "030-e2: 四魔女を召喚できる")
}

console.log("=== 031 学園の四魔女ルーナ ===")
{
    const s = game("031-attack", "attack")
    const me = put(s, "p1", "BSC31-031", 1)
    for (let i = 0; i < 3; i++) put(s, "p1", SONG, 0)
    s.players.p1.hand = ["BSC31-029"]
    attack(s, "p1", me, "031でアタック")
    assert(hasCard(s, "p1", "BSC31-029"), "031-e1: 歌3枚で四魔女を召喚できる")
    const s2 = game("031-attack-few", "attack")
    const me2 = put(s2, "p1", "BSC31-031", 1)
    put(s2, "p1", SONG, 0)
    s2.players.p1.hand = ["BSC31-029"]
    attack(s2, "p1", me2, "031でアタック2")
    assert(!hasCard(s2, "p1", "BSC31-029"), "031-e1: 歌1枚では召喚しない")
}
{
    const s = game("031-life", "attack")
    put(s, "p1", "BSC31-031", 4)
    const atk = put(s, "p1", "BSC31-029", 1)
    const reserveBefore = s.players.p2.reserve
    attack(s, "p1", atk, "四魔女でアタック")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 3 && s.players.p2.reserve === reserveBefore + 2, "031-e2: アタックで減らした分＋追加でライフのコアをリザーブへ")
}

console.log("=== 032 イルマ・イマージュ ===")
{
    const s = game("032-summon")
    s.players.p1.deck = ["BSC31-029", SONG, RED1, ...s.players.p1.deck]
    summon(s, "p1", "BSC31-032", "032を召喚")
    assert(s.players.p1.hand.includes("BSC31-029") && s.players.p1.hand.includes(SONG) && s.players.p1.trashCards.includes(RED1), "032-e1: 四魔女と歌マジックを手札へ、残り破棄")
}
{
    const s = game("032-destroy")
    const me = put(s, "p1", "BSC31-032", 3)
    s.players.p1.hand = ["BSC31-029"]
    oppDestroys(s, me)
    assert(hasCard(s, "p1", "BSC31-029"), "032-e2: 四魔女を召喚できる")
    const s2 = game("032-destroy-own")
    const me2 = put(s2, "p1", "BSC31-032", 3)
    s2.players.p1.hand = ["BSC31-029"]
    ownDestroys(s2, me2)
    assert(!hasCard(s2, "p1", "BSC31-029"), "032-e2: 自分の効果の破壊では召喚しない")
}

console.log("すべてのチェックに合格しました 🎉（part1963）")
