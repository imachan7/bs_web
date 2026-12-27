// smoke パート2052（SDBSC47 F47-43：BSC33-052 詩姫学園カードゲーム部 ～冬～。
// 【オンステージ】/【フレンド】の「コストを支払わずに」を「1コスト支払って」に変更。#2125 設計：F47-43）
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
import type { CardInstance, GameState, PlayerId } from "./helpers"

const TARGET = "BSC33-052" // 詩姫学園カードゲーム部 ～冬～（黄ネクサス・コスト3・Lv1:0コア/Lv2:1コア）
const ONSTAGE = "BSC33-010" // ［学園制服］オージェリア・ディーン（黄・コスト4・詩姫/制服/衣装・【オンステージ】）
const FRIEND = "BSC28-006" // ［学園制服］バンリ・ソラ（黄・コスト5・詩姫/制服/衣装・【フレンド】Lv1・2）
const FRIEND_SUMMON = "BSC16-009" // ノア・フルール（黄・コスト5・詩姫/衣装。フレンドの条件コスト5〜7に合う）
const BAN = "BS44-077" // オリンの黄金街道（ネクサス・Lv1・2「お互い、バースト効果以外でコストを支払わずにスピリット/ブレイヴを召喚できない」）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const HOST4 = "BS32-050" // ブル庵和尚（青・コスト4・BP8000・効果なし）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "詩姫学園カードゲーム部 ～冬～" && getCard(TARGET).type === "nexus" && getCard(TARGET).cost === 3, "TARGETは黄ネクサス・コスト3")
    assert(getCard(TARGET).effects.length === 2, "TARGETのエントリ数=2")
    assert(getCard(ONSTAGE).name.includes("オージェリア・ディーン") && getCard(ONSTAGE).family.includes("衣装"), "ONSTAGEは衣装")
    assert(getCard(FRIEND).name.includes("バンリ・ソラ") && getCard(FRIEND).family.includes("詩姫"), "FRIENDは詩姫")
    assert(getCard(FRIEND_SUMMON).name === "ノア・フルール" && getCard(FRIEND_SUMMON).cost === 5 && getCard(FRIEND_SUMMON).family.includes("詩姫"), "FRIEND_SUMMONはコスト5の詩姫")
    assert(getCard(BAN).name === "オリンの黄金街道" && getCard(BAN).type === "nexus", "BANはネクサス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).effects.length === 0, "VANILLA")
    assert(getCard(HOST4).cost === 4 && getCard(HOST4).effects.length === 0, "HOST4")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 10
        p.life = 5
        p.hand = []
        p.trashCards = []
        p.trashCores = 0
        p.deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function onField(s: GameState, pid: PlayerId, cardId: string): CardInstance | undefined {
    const f = s.players[pid].field
    return [...f.spirits, ...f.nexuses].find((i) => i.cardId === cardId)
}

// 選択待ちを答え続ける。option は prefer の希望順（部分一致）で選び、出た文面を seen に控える
function answerAll(s: GameState, prefer: string[] = ["発動する"], seen: string[] = []): void {
    for (let i = 0; i < 40 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        seen.push(`${pc.kind}:${pc.prompt}|${(pc.options ?? []).join("/")}`)
        if (pc.kind === "option") {
            const opt = prefer.map((p) => pc.options?.find((o) => o.includes(p))).find((o) => o !== undefined)
            act(s, pc.pid, { type: "resolveChoice", option: opt ?? pc.options?.[0]! })
        } else if (pc.kind === "card" && pc.orderPick) {
            act(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys })
        } else if (pc.kind === "card") {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        } else {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
    }
}

const askedRewrite = (seen: string[]): boolean => seen.some((t) => t.includes("「コストを支払わずに」を「1コスト支払って」に変更しますか"))

// 【オンステージ】を発揮する盤面（052 は Lv1＝0コア、候補は手札の同名衣装）
function onstageGame(seed: string, interactive = true): { s: GameState; host: CardInstance } {
    const s = game(seed, interactive)
    put(s, "p1", TARGET, 0)
    const host = put(s, "p1", ONSTAGE, 1)
    s.players.p1.hand = [ONSTAGE]
    s.phase = "attack"
    return { s, host }
}

// 【フレンド】でアタックする盤面（052 は Lv2＝1コア、デッキの上は条件に合う詩姫）
function friendGame(seed: string, interactive = true): { s: GameState; attacker: CardInstance } {
    const s = game(seed, interactive)
    put(s, "p1", TARGET, 1)
    const attacker = put(s, "p1", FRIEND, 1)
    s.players.p1.deck = [FRIEND_SUMMON, ...Array.from({ length: 39 }, () => VANILLA)]
    s.phase = "attack"
    return { s, attacker }
}

console.log("=== 1. 052-1 オンステージ：選ぶ前に変更を聞かれ、変更すると1コスト支払って召喚 ===")
{
    const { s, host } = onstageGame("rewrite-onstage-yes")
    const err = act(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "BSC33-010-e1" })
    assert(err === null, `オンステージが使える（err=${err}）`)
    // 最初の選択待ちが変更の確認で、召喚するカードの選択より前
    assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("変更しますか"), "選ぶ前に変更を聞かれる")
    const seen: string[] = []
    answerAll(s, ["1コスト支払って召喚する"], seen)
    assert(askedRewrite(seen), "変更の選択肢が出た")
    assert(onField(s, "p1", ONSTAGE) !== undefined, "変更して召喚した")
    assert(s.players.p1.trashCores === 1, `1コストを支払った（トラッシュのコア=${s.players.p1.trashCores}）`)
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === VANILLA, "後段のドローも通常どおり")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === ONSTAGE, "発揮した個体はデッキの下へ")
}

console.log("=== 2. 052-1 オンステージ：変更しなければコストを支払わずに召喚 ===")
{
    const { s, host } = onstageGame("rewrite-onstage-no")
    act(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "BSC33-010-e1" })
    const seen: string[] = []
    answerAll(s, ["コストを支払わずに召喚する"], seen)
    assert(askedRewrite(seen), "前提：変更を聞かれた")
    assert(onField(s, "p1", ONSTAGE) !== undefined, "変更せずに召喚した")
    assert(s.players.p1.trashCores === 0, "コストを支払っていない")
}

console.log("=== 3. 052-1 フレンド：変更して1コスト支払って疲労状態で召喚 ===")
{
    const { s, attacker } = friendGame("rewrite-friend-yes")
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    const seen: string[] = []
    answerAll(s, ["発動する", "1コスト支払って召喚する"], seen)
    assert(askedRewrite(seen), "フレンドでも変更を聞かれた")
    const summoned = onField(s, "p1", FRIEND_SUMMON)
    assert(summoned !== undefined && summoned.isRested, "変更して疲労状態で召喚した")
    assert(s.players.p1.trashCores === 1, `1コストを支払った（トラッシュのコア=${s.players.p1.trashCores}）`)
}

console.log("=== 4. 052-1 フレンド：変更しなければコストを支払わずに召喚 ===")
{
    const { s, attacker } = friendGame("rewrite-friend-no")
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    const seen: string[] = []
    answerAll(s, ["発動する", "コストを支払わずに召喚する"], seen)
    assert(askedRewrite(seen), "前提：変更を聞かれた")
    assert(onField(s, "p1", FRIEND_SUMMON) !== undefined, "変更せずに召喚した")
    assert(s.players.p1.trashCores === 0, "コストを支払っていない")
}

console.log("=== 5. 052-1 制約下オンステージ：変更すれば候補が出て召喚でき、しなければ候補が出ない ===")
{
    const { s, host } = onstageGame("rewrite-ban-onstage-yes")
    put(s, "p2", BAN, 0)
    assert(onField(s, "p2", BAN) !== undefined, "前提：無償召喚の制約が場にある")
    const err = act(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "BSC33-010-e1" })
    assert(err === null, `制約下でもオンステージ自体は使える（err=${err}）`)
    const seen: string[] = []
    answerAll(s, ["1コスト支払って召喚する"], seen)
    assert(askedRewrite(seen), "制約下でも変更を聞かれた")
    assert(onField(s, "p1", ONSTAGE) !== undefined, "変更すれば有償扱いで召喚できる")
    assert(s.players.p1.trashCores === 1, "1コストを支払った")
}
{
    const { s, host } = onstageGame("rewrite-ban-onstage-no")
    put(s, "p2", BAN, 0)
    act(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "BSC33-010-e1" })
    const seen: string[] = []
    answerAll(s, ["コストを支払わずに召喚する"], seen)
    assert(askedRewrite(seen), "前提：変更を聞かれた")
    assert(onField(s, "p1", ONSTAGE) === undefined, "変更しなければ制約で候補が出ず召喚できない")
    assert(s.players.p1.hand.includes(ONSTAGE), "候補のカードは手札に残る")
    assert(s.players.p1.trashCores === 0, "コストを支払っていない")
}

console.log("=== 6. 052-1 制約下フレンド：変更すれば召喚でき、しなければ召喚できない ===")
{
    const { s, attacker } = friendGame("rewrite-ban-friend-yes")
    put(s, "p2", BAN, 0)
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    const seen: string[] = []
    answerAll(s, ["発動する", "1コスト支払って召喚する"], seen)
    assert(askedRewrite(seen), "制約下でも変更を聞かれた")
    assert(onField(s, "p1", FRIEND_SUMMON) !== undefined, "変更すれば有償扱いで召喚できる")
    assert(s.players.p1.trashCores === 1, "1コストを支払った")
}
{
    const { s, attacker } = friendGame("rewrite-ban-friend-no")
    put(s, "p2", BAN, 0)
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    const seen: string[] = []
    answerAll(s, ["発動する", "コストを支払わずに召喚する"], seen)
    assert(askedRewrite(seen), "前提：変更を聞かれた")
    assert(onField(s, "p1", FRIEND_SUMMON) === undefined, "変更しなければ制約で召喚できない")
    assert(s.players.p1.trashCards.includes(FRIEND_SUMMON), "オープンしたカードは残りとしてトラッシュへ")
    assert(s.players.p1.trashCores === 0, "コストを支払っていない")
}

console.log("=== 7. 052-1 払えないときは変更を聞かれない ===")
{
    // リザーブ0・場のコアは発揮する個体の1個だけ（戻るとリザーブ1個）。
    // 1コスト＋維持コア1個＝2個に届かないので変更の選択肢は出ない
    const { s, host } = onstageGame("rewrite-cant-pay-onstage")
    s.players.p1.reserve = 0
    act(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "BSC33-010-e1" })
    const seen: string[] = []
    answerAll(s, ["1コスト支払って召喚する"], seen)
    assert(!askedRewrite(seen), "払えないときは変更を聞かれない")
    assert(onField(s, "p1", ONSTAGE) !== undefined, "前提：無償召喚自体は成立した")
    assert(s.players.p1.trashCores === 0, "コストを支払っていない")
}
{
    // フレンド：リザーブ0・場のコアはアタッカー1個＋052の1個＝2個だが、
    // 052のコアはLv2維持に要る分も含め財布に入るため、ここでは052をLv1（0コア）にし
    // アタッカー1個だけにして1コスト＋維持コアに届かなくする
    const s = game("rewrite-cant-pay-friend")
    put(s, "p1", TARGET, 0)
    const attacker = put(s, "p1", FRIEND, 1)
    s.players.p1.reserve = 0
    s.players.p1.deck = [FRIEND_SUMMON, ...Array.from({ length: 39 }, () => VANILLA)]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    const seen: string[] = []
    answerAll(s, ["発動する", "1コスト支払って召喚する"], seen)
    assert(!askedRewrite(seen), "フレンドでも払えないときは変更を聞かれない")
    assert(onField(s, "p1", FRIEND_SUMMON) !== undefined, "前提：無償召喚自体は成立した")
    assert(s.players.p1.trashCores === 0, "コストを支払っていない")
}

console.log("=== 8. 052-1 他の効果の無償召喚・相手のキーワードでは聞かれない ===")
{
    const s = game("rewrite-other-effect")
    put(s, "p1", TARGET, 0)
    const src = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [VANILLA]
    resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
    const seen: string[] = []
    answerAll(s, ["1コスト支払って召喚する"], seen)
    assert(!askedRewrite(seen), "キーワードでない無償召喚では変更を聞かれない")
    assert(s.players.p1.field.spirits.filter((i) => i.cardId === VANILLA).length === 2, "前提：無償召喚自体は成立した")
    assert(s.players.p1.trashCores === 0, "コストを支払っていない")
}
{
    // summon アクションでも、summonedBy がキーワードでない無償召喚では聞かれない
    const s = game("rewrite-other-summon")
    put(s, "p1", TARGET, 0)
    const src = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [VANILLA]
    resolveAction(s, "p1", src, { type: "summon", from: "hand", count: 1 })
    const seen: string[] = []
    answerAll(s, ["1コスト支払って召喚する"], seen)
    assert(!askedRewrite(seen), "キーワードでない summon の無償召喚では変更を聞かれない")
    assert(s.players.p1.field.spirits.filter((i) => i.cardId === VANILLA).length === 2, "前提：無償召喚自体は成立した")
    assert(s.players.p1.trashCores === 0, "コストを支払っていない")
}
{
    const s = game("rewrite-opponent-onstage")
    put(s, "p1", TARGET, 0)
    const host = put(s, "p2", ONSTAGE, 1)
    s.players.p2.hand = [ONSTAGE]
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const err = act(s, "p2", { type: "activateAbility", instanceId: host.instanceId, effectId: "BSC33-010-e1" })
    assert(err === null, `前提：相手のオンステージが使える（err=${err}）`)
    const seen: string[] = []
    answerAll(s, ["1コスト支払って召喚する"], seen)
    assert(!askedRewrite(seen), "相手の【オンステージ】では変更を聞かれない")
    assert(onField(s, "p2", ONSTAGE) !== undefined, "前提：相手の無償召喚自体は成立した")
    assert(s.players.p2.trashCores === 0, "相手はコストを支払っていない")
}

console.log("=== 9. 052-1 2枚場にあっても1コストのまま（重ならない） ===")
{
    const { s, host } = onstageGame("rewrite-two-copies")
    put(s, "p1", TARGET, 0)
    assert(s.players.p1.field.nexuses.filter((i) => i.cardId === TARGET).length === 2, "前提：052が2枚場にある")
    act(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "BSC33-010-e1" })
    const seen: string[] = []
    answerAll(s, ["1コスト支払って召喚する"], seen)
    assert(askedRewrite(seen), "変更を聞かれた")
    assert(onField(s, "p1", ONSTAGE) !== undefined, "召喚した")
    assert(s.players.p1.trashCores === 1, `支払いは1コストだけ（トラッシュのコア=${s.players.p1.trashCores}）`)
}

console.log("=== 10. 052-1 1コストはフィールドとリザーブの両方から払える ===")
{
    // リザーブ0。発揮する個体が戻ってリザーブ1個、維持コアと1コストの合計2個には
    // 場の別のスピリットのコアが要る
    const { s, host } = onstageGame("rewrite-pay-from-field")
    const other = put(s, "p1", VANILLA, 3)
    s.players.p1.reserve = 0
    act(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "BSC33-010-e1" })
    const seen: string[] = []
    answerAll(s, ["1コスト支払って召喚する"], seen)
    assert(askedRewrite(seen), "フィールドのコアで払える場面でも変更を聞かれた")
    assert(onField(s, "p1", ONSTAGE) !== undefined, "召喚した")
    assert(s.players.p1.trashCores === 1, "1コストを支払った")
    assert(other.cores < 3, `フィールドのコアも使った（別のスピリットのコア=${other.cores}）`)
}

console.log("=== 11. 052-1 非対話（AI）は変更しない ===")
{
    const { s, host } = onstageGame("rewrite-ai-onstage", false)
    act(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "BSC33-010-e1" })
    assert(s.pendingChoice === null, "非対話では選択待ちにならない")
    assert(onField(s, "p1", ONSTAGE) !== undefined, "無償で召喚した")
    assert(s.players.p1.trashCores === 0, "AIは変更して支払わない")
}
{
    const { s, attacker } = friendGame("rewrite-ai-friend", false)
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(onField(s, "p1", FRIEND_SUMMON) !== undefined, "フレンドも無償で召喚した")
    assert(s.players.p1.trashCores === 0, "AIは変更して支払わない")
}

console.log("=== 12. 052-2 Lv2フラッシュ：制服をデッキの下に戻して相手1体BP-4000、BP0なら破壊 ===")
{
    const s = game("flash-bp-minus")
    const nexus = put(s, "p1", TARGET, 1) // Lv2
    const attacker = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.hand = [ONSTAGE] // 系統：「制服」
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    answerAll(s)
    handleAction(s, "p2", { type: "pass" })
    const err = act(s, "p1", { type: "activateAbility", instanceId: nexus.instanceId, effectId: "BSC33-052-e2" })
    assert(err === null, `Lv2フラッシュが使える（err=${err}）`)
    answerAll(s)
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === ONSTAGE, "手札の制服をデッキの下に戻した")
    assert(onField(s, "p2", VANILLA) === undefined && s.players.p2.trashCards.includes(VANILLA), "BP0になった相手スピリットを破壊した")
    assert(opp.cores === 1, "前提：破壊された個体のコアは1個だった")
}
{
    // BPが残る相手は破壊されず、このターンの間BP-4000
    const s = game("flash-bp-minus-survive")
    const nexus = put(s, "p1", TARGET, 1)
    const attacker = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", HOST4, 1) // BP8000
    s.players.p1.hand = [ONSTAGE]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    answerAll(s)
    handleAction(s, "p2", { type: "pass" })
    act(s, "p1", { type: "activateAbility", instanceId: nexus.instanceId, effectId: "BSC33-052-e2" })
    answerAll(s)
    assert(onField(s, "p2", HOST4) !== undefined, "BPが残る相手は破壊されない")
    assert(effectiveBp(s, "p2", opp) === 4000, `このターンの間BP-4000（BP=${effectiveBp(s, "p2", opp)}）`)
}
{
    // Lv1では使えない
    const s = game("flash-lv1")
    const nexus = put(s, "p1", TARGET, 0) // Lv1
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [ONSTAGE]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    answerAll(s)
    handleAction(s, "p2", { type: "pass" })
    const err = act(s, "p1", { type: "activateAbility", instanceId: nexus.instanceId, effectId: "BSC33-052-e2" })
    assert(err !== null, "Lv1ではフラッシュ効果を使えない")
    assert(s.players.p1.hand.includes(ONSTAGE), "前提：制服は手札に残っている")
}

console.log("すべてのチェックに合格しました 🎉（part2052）")
