// smoke パート1966（PROMO17-u03：PB17-RVX01・RVX02・RVX03・P17-17。F17-4 相手の『召喚時』効果を手札から引き取る）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    fireBurstOnEvent,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    timedHas,
    viewFor,
} from "./helpers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { validateCombineBrave } from "../../server/src/logic/validateBrave"
import { braveCombineCandidates, canCombineBraveCount } from "../../shared/summon"
import { instanceSymbolCount } from "../../shared/rules/symbols"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000/4000）
const BIG = "BS31-035" // 緑・BP13000/20000・バニラ
const ULT = "BS24-066" // アルティメット・コスト5・BP10000
const PEN = "BS10-044" // 森の妖精ペンタン（黄・コスト2・バニラ）
const PEN5 = "BS19-054" // 賢者ペンタン（黄・コスト5・歌鳥）
const PEN_BRAVE = "BS22-063" // ペンタンブレイヴ（黄・歌鳥）
const NORMAL_BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（赤・通常ブレイヴ）
const IMAJIN = "BS35-067" // 武龍魔神（異魔神）
const IMAJIN2 = "BS35-068" // 式鬼魔神（異魔神）

const LINK = "P17-17"
const DRAW = "BS19-014" // ダーク・ソードール（紫・コスト3。召喚時：1枚ドロー＋【連鎖：黄】ブロックされない）
const BP_UP = "SD26-005" // テスタロッサ・ドラゴン（赤・コスト6。召喚時：自身BP+10000）
const RED_DESTROY = "BS20-005" // クイックサンド・ドラゴン（赤・コスト4。召喚時：BP4000以下を破壊）
const TWO = "BS11-019" // ダンデラビット（緑・コスト3。召喚時が2つ：リザーブへ1個／星魂へ1個）
const DRAW_BRAVE = "BS10-064" // 骸戦車ゲパルバート（紫・ブレイヴ・コスト3。召喚時：1枚ドロー）
const SOUL = "BS35-025" // 丁騎士シュバリエ（緑・コスト3。召喚時：BP5000以下を疲労／ソウルコア払いなら自身にコア1個）
const MAY = "BS15-040" // ネコマーダ（黄・コスト3。召喚時：手札1枚を破棄「することで」1枚ドロー。任意）
const FUUIN = "BS39-034" // ロボロフ（黄・コスト2。【封印時】召喚/アタック時。任意）
const SPIRIT_STOP = "BS30-035" // アトライア・ハイドラ（お互いの『このスピリットの召喚時』は発揮されない）
const BLUE_ARMOR = "BS09-X38" // オーディーンType-X（Lv3【装甲】全色。召喚時：相手の手札6枚以上なら3体をデッキの上へ）
const RED_ARMOR = "BS03-043" // ホタルリ（白・BP3000・【装甲：赤/紫】）
const FAIR = "BS18-081" // フェアヴァイレ（バースト：相手の召喚時発揮後）
const REVIVE = "BS31-100" // 式鬼神オブザデッド（紫・マジック。トラッシュの呪鬼/霊獣を召喚）
const MUST_PAY = "BS13-051" // ズガネーク（紫・ブレイヴ・コスト4。召喚時：自分のスピリット1体を破壊「することで」相手が1体を選んで破壊。入口の発動確認が無い形）
const LIFE_TOLL = "SD40-001" // 邪心のサイゾー（神皇などの召喚にライフ1個）
const PICK2 = "BS15-007" // ゼニス・ドラグーン（赤・コスト6。召喚時：BP5000以下を破壊、手札1枚破棄で BP10000以上を破壊）
const TAKE = "発動する"

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [
        ["PB17-RVX01", "歌鳥の覇王ジーク・ヤマト・ペンタン"],
        ["PB17-RVX02", "超皇帝ジークペンタン・ノヴァ"],
        ["PB17-RVX03", "シャイニング・ペンタン・オーバーレイ"],
        [LINK, "南海の守護神リンクウ"],
        [DRAW, "ダーク・ソードール"],
        [BP_UP, "テスタロッサ・ドラゴン"],
        [RED_DESTROY, "クイックサンド・ドラゴン"],
        [TWO, "ダンデラビット"],
        [DRAW_BRAVE, "骸戦車ゲパルバート"],
        [SOUL, "丁騎士シュバリエ"],
        [MAY, "ネコマーダ"],
        [FUUIN, "ロボロフ"],
        [SPIRIT_STOP, "アトライア・ハイドラ"],
        [BLUE_ARMOR, "要塞騎神オーディーンType-X"],
        [RED_ARMOR, "ホタルリ"],
        [FAIR, "フェアヴァイレ"],
        [REVIVE, "式鬼神オブザデッド"],
        [MUST_PAY, "ズガネーク"],
        [LIFE_TOLL, "焔三忍 邪心のサイゾー"],
        [PICK2, "ゼニス・ドラグーン"],
        [PEN, "森の妖精ペンタン"],
        [PEN5, "賢者ペンタン"],
        [PEN_BRAVE, "ペンタンブレイヴ"],
        [NORMAL_BRAVE, "砲凰竜フェニック・キャノン"],
    ]
    for (const [id, name] of names) assert(getCard(id).name === name, `${id} は${name}`)
    assert([IMAJIN, IMAJIN2].every((id) => getCard(id).family.includes("異魔神")), "異魔神2種")
    assert([PEN_BRAVE, NORMAL_BRAVE].every((id) => getCard(id).type === "brave" && !getCard(id).family.includes("異魔神")), "異魔神でないブレイヴ2種")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 14
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.trashCards = []
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const f = s.players[pid].field
    const type = getCard(cardId).type
    ;(type === "ultimate" ? f.ultimates : type === "nexus" ? f.nexuses : f.spirits).push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const find = (s: GameState, pid: PlayerId, cardId: string): CardInstance | undefined => s.players[pid].field.spirits.find((x) => x.cardId === cardId)
const onField = (s: GameState, pid: PlayerId, inst: CardInstance): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].some((x) => x.instanceId === inst.instanceId)

function ok(s: GameState, pid: PlayerId, action: GameAction, label: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label}（${err ?? "ok"}）`)
}

const asking = (s: GameState): boolean => s.pendingChoice?.summonTakeover !== undefined

type Pick = "skip" | { id: string } | { option: string } | { card: number }

function reply(s: GameState, p?: Pick): void {
    const c = s.pendingChoice!
    const a: Extract<GameAction, { type: "resolveChoice" }> = { type: "resolveChoice" }
    if (p === "skip") {
        // 何も付けない＝選ばない
    } else if (p) Object.assign(a, "id" in p ? { instanceId: p.id } : "option" in p ? { option: p.option } : { cardIndex: p.card })
    else if (c.orderPick) a.order = [...c.orderPick.keys]
    else if (c.kind === "target") a.instanceId = c.candidates.find((id) => !c.selectedIds?.includes(id))!
    else if (c.kind === "option") a.option = c.options![0]!
    else a.cardIndex = c.cardIndices!.find((i) => !c.selectedCardIndices?.includes(i))!
    const err = handleAction(s, c.pid, a)
    if (err !== null) {
        assert(false, `選択「${c.prompt}」に答えられる（${err}）`)
        s.pendingChoice = null
    }
}

// 引き取ると答え、続けて出る支払い（置くコアの数）に1個で答える。soul＝リザーブの[ソウルコア]も支払いに使う
function take(s: GameState, soul = false): void {
    reply(s, { option: TAKE })
    const c = s.pendingChoice
    if (c === null || !c.prompt.includes("置くコアの数")) return
    const err = handleAction(s, c.pid, { type: "resolveChoice", option: c.options![0]!, ...(soul ? { paySoulCoreFromReserve: true } : {}) })
    assert(err === null, `リンクウの召喚コストを払える（${err ?? "ok"}）`)
}

// 残りの選択待ちに先頭で答える。引き取りの確認だけは takeover の答えを使う
function finish(s: GameState, takeover: "take" | "skip" = "skip"): void {
    for (let n = 0; s.pendingChoice && n < 40; n++) reply(s, asking(s) ? (takeover === "take" ? { option: TAKE } : "skip") : undefined)
    assert(s.pendingChoice === null, "選択待ちが残らない")
}

function summon(s: GameState, pid: PlayerId, cardId: string, extra: Partial<Extract<GameAction, { type: "summon" }>> = {}): void {
    s.players[pid].hand.push(cardId)
    ok(s, pid, { type: "summon", handIndex: s.players[pid].hand.length - 1, ...extra } as GameAction, `${getCard(cardId).name}を召喚できる`)
}

const bpOf = (s: GameState, pid: PlayerId, inst: CardInstance): number => effectiveBp(s, pid, inst)

console.log("=== 1. PB17-RVX01（Sバースト／ペンタンの指定アタック） ===")
{
    const scene = (target: string) => {
        const s = game(`rvx01-${target}`)
        const o = put(s, "p2", target)
        placeBurst(s, "p1", "PB17-RVX01")
        fireBurstOnEvent(s, "p1", "ownLifeDamaged", undefined, undefined, undefined)
        finish(s)
        return { s, o, me: find(s, "p1", "PB17-RVX01") }
    }
    const a = scene(ULT)
    assert(!onField(a.s, "p2", a.o) && a.me !== undefined, "RVX01：Sバースト。BP10000 のアルティメットを BP-15000 で破壊し、このカードを召喚する")
    assert(a.s.players.p1.reserve === 14 - 1 && a.s.players.p1.trashCores === 0, "RVX01：召喚は無償（置くコア1個だけ）")
    const big = game("rvx01-big")
    const b = put(big, "p2", BIG, 9)
    placeBurst(big, "p1", "PB17-RVX01")
    fireBurstOnEvent(big, "p1", "ownLifeDamaged", undefined, undefined, undefined)
    finish(big)
    assert(onField(big, "p2", b) && bpOf(big, "p2", b) === 5000 && find(big, "p1", "PB17-RVX01") !== undefined, "RVX01：BP が残れば破壊しない（召喚はする）")
    const none = game("rvx01-none")
    placeBurst(none, "p1", "PB17-RVX01")
    fireBurstOnEvent(none, "p1", "ownLifeDamaged", undefined, undefined, undefined)
    finish(none)
    assert(find(none, "p1", "PB17-RVX01") !== undefined, "RVX01：対象がいなくても召喚する")
}
{
    const aim = (cores: number, attacker: string, target: string) => {
        const s = game(`rvx01-aim-${cores}-${attacker}-${target}`)
        put(s, "p1", "PB17-RVX01", cores)
        const a = put(s, "p1", attacker)
        const o = put(s, "p2", target)
        s.phase = "attack"
        return handleAction(s, "p1", { type: "attack", instanceId: a.instanceId, targetSpiritInstanceId: o.instanceId }) === null
    }
    assert(aim(2, PEN, VANILLA) && aim(2, PEN, ULT), "RVX01：Lv2。味方の「ペンタン」はスピリットもアルティメットも指定してアタックできる")
    assert(!aim(1, PEN, VANILLA), "RVX01：Lv1 では指定できない")
    assert(!aim(2, VANILLA, VANILLA), "RVX01：名前に「ペンタン」が無ければ指定できない")
}

console.log("=== 2. PB17-RVX02（煌臨／好きなだけ召喚／Lv1からブロックされない） ===")
{
    const kourin = (base: string, setup?: (s: GameState) => void) => {
        const s = game(`rvx02-${base}`)
        s.players.p1.soulCore = { zone: "reserve" }
        const b = put(s, "p1", base)
        s.players.p1.hand = [PEN, VANILLA, "PB17-RVX02"]
        s.players.p1.trashCards = [PEN_BRAVE, VANILLA]
        setup?.(s)
        s.phase = "attack"
        ok(s, "p1", { type: "attack", instanceId: b.instanceId }, "アタックできる")
        if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "kourin", handIndex: s.players.p1.hand.indexOf("PB17-RVX02"), targetInstanceId: b.instanceId })
        return { s, b, err }
    }
    const a = kourin(PEN5)
    assert(a.err === null && a.b.cardId === "PB17-RVX02" && a.s.players.p1.soulCore?.zone === "trash", `RVX02：コスト5以上の「ペンタン」に《煌臨》できる（${a.err ?? "ok"}）`)
    finish(a.s)
    assert(find(a.s, "p1", PEN) !== undefined, "RVX02：手札の「ペンタン」のスピリットを召喚する")
    assert(find(a.s, "p1", PEN_BRAVE) !== undefined || (a.s.players.p1.field.spirits.some((x) => (x.braveRefs?.length ?? 0) > 0)), "RVX02：トラッシュの「ペンタン」のブレイヴも召喚する")
    assert(a.s.players.p1.hand.join() === VANILLA && a.s.players.p1.trashCards.join() === VANILLA, "RVX02：名前の違うカードは手札にもトラッシュにも残る")
    const skip = kourin(PEN5)
    for (let n = 0; skip.s.pendingChoice && n < 10; n++) reply(skip.s, "skip")
    assert(skip.s.players.p1.hand.includes(PEN) && skip.s.players.p1.trashCards.includes(PEN_BRAVE), "RVX02：1枚も召喚しないことも選べる")
    assert(kourin(PEN).err !== null, "RVX02：コスト2の「ペンタン」には重ねられない")
    assert(kourin("BS31-035").err !== null, "RVX02：名前に「ペンタン」が無ければ重ねられない")

    const block = (cores: number, attacker: string, blockerCores: number) => {
        const s = game(`rvx02-block-${cores}-${attacker}-${blockerCores}`)
        put(s, "p1", "PB17-RVX02", cores)
        const at = put(s, "p1", attacker)
        const bl = put(s, "p2", BIG, blockerCores)
        s.phase = "attack"
        ok(s, "p1", { type: "attack", instanceId: at.instanceId }, "アタックできる")
        return declareBlock(s, "p2", bl.instanceId) === null
    }
    const lv2 = getCard(BIG).levels[1]!.cores
    assert(!block(2, PEN, 1), "RVX02：Lv2。「ペンタン」は Lv1 の相手からブロックされない")
    assert(block(2, PEN, lv2), "RVX02：Lv2 の相手はブロックできる")
    assert(block(1, PEN, 1) && block(2, VANILLA, 1), "RVX02：自身が Lv1／名前の違うスピリットなら Lv1 の相手もブロックできる")
}

console.log("=== 3. PB17-RVX03（異魔神と異魔神でないブレイヴ1つずつ／召喚して回復／シンボル×BP-6000） ===")
{
    const scene = (attached: string[], next: string) => {
        const s = game(`rvx03-${attached.join("-")}-${next}`)
        const me = put(s, "p1", "PB17-RVX03")
        for (const id of attached) attachBrave(s, "p1", me, put(s, "p1", id), getCard(id).family.includes("異魔神") ? { slot: "left" } : undefined)
        const b = put(s, "p1", next)
        const screen = braveCombineCandidates(s, "p1", next, { braveInstanceId: b.instanceId }).includes(me.instanceId)
        const server = validateCombineBrave(s, "p1", b.instanceId, me.instanceId) === null
        assert(screen === server && canCombineBraveCount(s, "p1", me, next) === screen, `RVX03：画面の候補とサーバーの判定が同じ（${attached.length}つ＋${getCard(next).name}）`)
        if (screen) {
            ok(s, "p1", { type: "combineBrave", braveInstanceId: b.instanceId, hostInstanceId: me.instanceId }, "合体できる")
            finish(s)
        }
        return { screen, refs: me.braveRefs?.length ?? 0 }
    }
    const one = scene([IMAJIN], NORMAL_BRAVE)
    assert(one.screen && one.refs === 2, "RVX03：異魔神1つに、異魔神でないブレイヴを足せる")
    const two = scene([NORMAL_BRAVE], IMAJIN)
    assert(two.screen && two.refs === 2, "RVX03：順番が逆でも合体できる")
    assert(!scene([IMAJIN], IMAJIN2).screen, "RVX03：異魔神2つは合体できない")
    assert(!scene([NORMAL_BRAVE], PEN_BRAVE).screen, "RVX03：異魔神でないブレイヴ2つは合体できない")
    assert(!scene([IMAJIN, NORMAL_BRAVE], IMAJIN2).screen && !scene([IMAJIN, NORMAL_BRAVE], PEN_BRAVE).screen, "RVX03：3つ目はどちらの種類も合体できない")
    const s = game("rvx03-other")
    const other = put(s, "p1", BIG)
    attachBrave(s, "p1", other, put(s, "p1", IMAJIN), { slot: "left" })
    assert(!canCombineBraveCount(s, "p1", other, NORMAL_BRAVE), "RVX03：この効果を持たないスピリットは今までどおり1つだけ")
}
{
    const attack = (cores: number, hand: string[], target?: string, targetCores = 1) => {
        const s = game(`rvx03-attack-${cores}-${hand.join()}-${target}`)
        const me = put(s, "p1", "PB17-RVX03", cores)
        s.players.p1.hand = [...hand]
        const o = target === undefined ? undefined : put(s, "p2", target, targetCores)
        const o2 = target === undefined ? undefined : put(s, "p2", target, targetCores)
        s.phase = "attack"
        ok(s, "p1", { type: "attack", instanceId: me.instanceId }, "アタックできる")
        return { s, me, o, o2 }
    }
    const a = attack(1, [PEN_BRAVE])
    for (let n = 0; a.s.pendingChoice && n < 10; n++) reply(a.s, a.s.pendingChoice.options?.includes("発動する") ? { option: "発動する" } : undefined)
    assert(!a.me.isRested && a.s.players.p1.hand.length === 0, "RVX03：手札の歌鳥のブレイヴを召喚することで回復する")
    const no = attack(1, [PEN_BRAVE])
    reply(no.s, "skip")
    assert(no.me.isRested && no.s.players.p1.hand.length === 1, "RVX03：召喚しなければ回復しない")
    const none = attack(1, [NORMAL_BRAVE, PEN5])
    assert(none.s.pendingChoice === null && none.me.isRested, "RVX03：歌鳥のブレイヴが無ければ聞かない（歌鳥のスピリット・他のブレイヴは不可）")

    const lv1 = attack(1, [], BIG)
    finish(lv1.s)
    assert(bpOf(lv1.s, "p2", lv1.o!) === 13000, "RVX03：Lv1 では BP を下げない")
    const x1 = attack(2, [], BIG)
    finish(x1.s)
    assert([bpOf(x1.s, "p2", x1.o!), bpOf(x1.s, "p2", x1.o2!)].sort().join() === [13000, 7000].sort().join(), "RVX03：シンボル1つなら、選んだ1体を BP-6000")
    const small = attack(2, [], VANILLA)
    finish(small.s)
    assert(small.s.players.p2.field.spirits.length === 1, "RVX03：BP0 になった1体を破壊する")

    const s = game("rvx03-symbols")
    const me = put(s, "p1", "PB17-RVX03", 2)
    attachBrave(s, "p1", me, put(s, "p1", IMAJIN), { slot: "left" })
    refreshLevelAsOverrides(s)
    const o = put(s, "p2", BIG)
    const o2 = put(s, "p2", BIG)
    const symbols = instanceSymbolCount(me)
    s.phase = "attack"
    ok(s, "p1", { type: "attack", instanceId: me.instanceId }, "アタックできる")
    finish(s)
    assert(symbols === 2 && !([o, o2].every((x) => onField(s, "p2", x) && bpOf(s, "p2", x) === 7000)), "RVX03：シンボル2つでも、2体に-6000ではない")
    const left = [o, o2].filter((x) => onField(s, "p2", x)).map((x) => bpOf(s, "p2", x)).sort((x, y) => x - y)
    assert(left.join() === "1000,13000", `RVX03：シンボル2つなら、選んだ1体を BP-12000（${left.join()}）`)
}

console.log("=== 4. P17-17-e2・e3（Lv2以上のアタック/ブロック時、BP以下の相手1体を手札に戻す） ===")
{
    const attack = (cores: number, target: string) => {
        const s = game(`link-attack-${cores}-${target}`)
        const me = put(s, "p1", LINK, cores)
        const o = put(s, "p2", target)
        s.phase = "attack"
        ok(s, "p1", { type: "attack", instanceId: me.instanceId }, "アタックできる")
        finish(s)
        return !onField(s, "p2", o) && s.players.p2.hand.includes(target)
    }
    assert(attack(2, VANILLA), "P17-17：Lv2 のアタック時に手札へ戻す")
    assert(!attack(2, BIG) && !attack(1, VANILLA), "P17-17：BP が上の相手・Lv1 では戻さない")
    const s = game("link-block")
    const at = put(s, "p1", BIG)
    const other = put(s, "p1", VANILLA)
    const me = put(s, "p2", LINK, 2)
    s.phase = "attack"
    ok(s, "p1", { type: "attack", instanceId: at.instanceId }, "アタックできる")
    const err = declareBlock(s, "p2", me.instanceId)
    finish(s)
    assert(err === null && !onField(s, "p1", other) && onField(s, "p1", at), "P17-17：ブロック時は、BP 以下の相手（アタックしていない側）を手札に戻す")
}

console.log("=== 5. P17-17-e1 基本（Q18034：コストを払う） ===")
{
    for (const interactive of [true, false]) {
        const s = game(`q18034-${interactive}`, interactive)
        s.players.p2.hand = [LINK]
        summon(s, "p1", DRAW)
        if (interactive) {
            assert(asking(s) && s.pendingChoice!.pid === "p2", "Q18034：相手（リンクウを持つ側）にだけ確認が出る")
            assert(!JSON.stringify(viewFor(s, { kind: "player", pid: "p1" })).includes(LINK), "確認中も、召喚した側の画面にリンクウの情報は出ない")
            take(s)
        }
        finish(s)
        const link = find(s, "p2", LINK)
        // コスト6・軽減なし（p2 の場に白/青シンボルが無い）＋置くコア1個
        assert(link !== undefined && s.players.p2.reserve === 14 - 6 - 1 && s.players.p2.trashCores === 6, `Q18034：コスト6を払って召喚する（対話${interactive}）`)
        assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === VANILLA && s.players.p1.hand.length === 0, "引き取った側が1枚ドローし、元の側はドローしない")
        assert(find(s, "p1", DRAW) !== undefined, "元のスピリットは召喚されたまま")
    }
}
{
    const s = game("decline")
    s.players.p2.hand = [LINK]
    summon(s, "p1", DRAW)
    const logBefore = s.log.length
    reply(s, "skip")
    assert(s.pendingChoice === null && s.players.p1.hand.length === 1 && s.players.p2.hand.join() === LINK, "断れば、元の効果がそのまま解決する")
    assert(!s.log.slice(logBefore).some((l) => JSON.stringify(l).includes("リンクウ")), "断ったことはログに出ない（手札にあることを知らせない）")
}
{
    // 使えないときは聞かない：コスト不足・持っていない・自分の召喚時
    const poor = game("poor")
    poor.players.p2.hand = [LINK]
    poor.players.p2.reserve = 6
    summon(poor, "p1", DRAW)
    assert(poor.pendingChoice === null && poor.players.p1.hand.length === 1, "コストと置くコアが足りなければ聞かず、元の効果が解決する")
    const own = game("own")
    own.players.p1.hand = [LINK]
    summon(own, "p1", DRAW)
    assert(own.pendingChoice === null && own.players.p1.hand.length === 2, "自分の召喚時には割り込まない")
    const same = (hand: string[]) => {
        const s = game("same-steps")
        s.players.p2.hand = hand
        s.players.p2.reserve = 0
        summon(s, "p1", DRAW)
        return JSON.stringify([s.log, s.players.p1, s.players.p2.field, s.pendingChoice]).replace(/"i\d+"|inst[^"]*/g, "")
    }
    assert(same([LINK]) === same([VANILLA]), "使えないリンクウを持っていても、ログも盤面も持っていないときと同じ")
    const vanilla = game("vanilla")
    vanilla.players.p2.hand = [LINK]
    summon(vanilla, "p1", VANILLA)
    assert(vanilla.pendingChoice === null, "召喚時効果を持たないスピリットの召喚では聞かない")
}

console.log("=== 6. Q18035〜Q18037・Q18044・Q18046（召喚できない場面） ===")
{
    const scene = (cores: number) => {
        const s = game(`q18035-${cores}`)
        // この召喚時効果は「相手の手札6枚以上」が条件。引き取った側から見た相手（p1）と、元の側から見た相手（p2）の両方で満たす
        s.players.p1.hand = Array.from({ length: 6 }, () => VANILLA)
        s.players.p2.hand = [LINK, ...Array.from({ length: 6 }, () => VANILLA)]
        put(s, "p1", VANILLA)
        put(s, "p2", VANILLA)
        summon(s, "p1", BLUE_ARMOR, { cores })
        return s
    }
    assert(!asking(scene(5)), "Q18035：青の装甲を持つスピリットの召喚時には使えない")
    assert(asking(scene(1)), "Q18035の対照：装甲が無い Lv1 で召喚したなら使える")
}
{
    const scene = () => {
        const s = game("q18036")
        s.players.p1.hand = [VANILLA]
        s.players.p2.hand = [LINK]
        summon(s, "p1", MAY)
        return s
    }
    const no = scene()
    assert(!asking(no) && no.pendingChoice?.pid === "p1", "Q18036：発揮するか選べる効果は、発揮すると決まるまで聞かない")
    reply(no, "skip")
    assert(no.pendingChoice === null && no.players.p2.hand.join() === LINK, "Q18036：発揮しなかったら召喚できない")
    const yes = scene()
    for (let n = 0; yes.pendingChoice?.pid === "p1" && n < 5; n++) reply(yes)
    assert(!asking(yes) && yes.players.p2.hand.join() === LINK, "Q18036の対照：引き取っても自分が払えない（手札が無い）なら使えない")
    const can = scene()
    can.players.p2.hand.push(VANILLA)
    reply(can)
    assert(asking(can) && can.players.p1.hand.join() === VANILLA, "Q18036の対照：発揮すると決めたら、コストを払う前に聞く")
    take(can)
    finish(can)
    assert(can.players.p1.hand.join() === VANILLA && can.players.p2.trashCards.join() === VANILLA && can.players.p2.hand.length === 1, "「〜することで」のコストは引き取った側が払い、引き取った側がドローする")
}
{
    // 発動の確認ではなく「払うか」の確認で決まる効果でも同じ
    const scene = () => {
        const s = game("q18036-pay")
        put(s, "p1", VANILLA)
        put(s, "p2", VANILLA)
        s.players.p2.hand = [LINK]
        summon(s, "p1", MUST_PAY)
        return s
    }
    const no = scene()
    assert(!asking(no) && no.pendingChoice?.pid === "p1", "Q18036：「〜することで」は、払うと決まるまで聞かない")
    reply(no, "skip")
    assert(no.pendingChoice === null && no.players.p2.hand.join() === LINK, "Q18036：払わなければ召喚できない")
    const yes = scene()
    reply(yes, { option: "発動する" })
    assert(asking(yes) && yes.players.p1.field.spirits.some((x) => x.cardId === VANILLA), "Q18036：払うと決めたら、払う前に聞く")
}
{
    const s = game("q18037")
    put(s, "p1", SPIRIT_STOP)
    s.players.p2.hand = [LINK]
    summon(s, "p1", DRAW_BRAVE)
    assert(s.pendingChoice === null && s.players.p1.hand.length === 1 && s.players.p2.hand.join() === LINK, "Q18037：リンクウが召喚時効果を発揮できないなら、召喚もできない（ブレイヴの召喚時はそのまま解決）")
}
{
    const scene = (whose: PlayerId[]) => {
        const s = game(`q18044-${whose.join()}`)
        for (const pid of ["p1", "p2"] as PlayerId[]) s.players[pid].soulCore = { zone: whose.includes(pid) ? "life" : "reserve" }
        s.players.p2.hand = [LINK]
        summon(s, "p1", FUUIN)
        for (let n = 0; s.pendingChoice?.pid === "p1" && n < 5; n++) reply(s)
        return s
    }
    const no = scene(["p1"])
    assert(!asking(no) && find(no, "p2", LINK) === undefined && no.players.p1.hand.length === 1, "Q18044：自分が《封印》していなければ、【封印時】の召喚時は引き取れない")
    const yes = scene(["p1", "p2"])
    assert(asking(yes), "Q18044の対照：自分も《封印》していれば聞く")
    take(yes)
    finish(yes)
    assert(find(yes, "p2", LINK)?.soulCoreOn === true && yes.players.p2.hand.length === 1, "引き取った側のライフの[ソウルコア]とリンクウのコアを入れ替えてドローする")
}
{
    const s = game("q18046")
    for (const pid of ["p1", "p2"] as PlayerId[]) s.players[pid].soulCore = { zone: "life" }
    const me = put(s, "p1", FUUIN)
    s.players.p2.hand = [LINK]
    s.phase = "attack"
    ok(s, "p1", { type: "attack", instanceId: me.instanceId }, "アタックできる")
    let asked = false
    for (let n = 0; s.pendingChoice && n < 5; n++) {
        asked ||= asking(s)
        reply(s)
    }
    assert(!asked && s.players.p1.hand.length === 1 && find(s, "p2", LINK) === undefined, "Q18046：『召喚/アタック時』がアタックで発揮されたときは使えない")
}

{
    // 召喚時効果を『アタック時』として発揮させる効果（BS41 にある形）でも同じ
    const s = game("q18046-as-attack")
    put(s, "p1", DRAW)
    s.players.p2.hand = [LINK]
    resolveAction(s, "p1", null, { type: "fireEffect", trigger: "onSummon", filter: { color: "purple" }, oneEffect: true, asAttackEffect: true })
    let asked = false
    for (let n = 0; s.pendingChoice && n < 5; n++) {
        asked ||= asking(s)
        reply(s, asking(s) ? "skip" : undefined)
    }
    assert(!asked && s.players.p1.hand.length === 1, "Q18046：召喚時効果を『アタック時』として発揮するときも使えない")
}

console.log("=== 7. Q18038〜Q18042・Q18048（引き取った後） ===")
{
    const scene = (accept: boolean) => {
        const s = game(`q18038-${accept}`)
        placeBurst(s, "p1", FAIR)
        s.players.p2.hand = [LINK]
        summon(s, "p1", DRAW)
        if (accept) take(s)
        else reply(s, "skip")
        const offered = s.pendingChoice?.pid === "p1" && JSON.stringify(s.pendingChoice).includes(FAIR)
        return { s, offered }
    }
    assert(scene(true).offered, "Q18038：引き取った側が召喚時効果を発揮したことになり、相手は「召喚時発揮後」のバーストを発動できる")
    assert(!scene(false).offered, "Q18038の対照：断れば、自分の召喚時では自分のバーストは発動しない")
}
{
    const scene = (yellowOn: PlayerId) => {
        const s = game(`q18039-${yellowOn}`)
        put(s, yellowOn, PEN)
        s.players.p2.hand = [LINK]
        summon(s, "p1", DRAW)
        take(s)
        finish(s)
        return timedHas(s, find(s, "p2", LINK)!, "unblockable")
    }
    assert(scene("p2") && !scene("p1"), "Q18039：【連鎖】は引き取った側のシンボルを見る")
}
{
    const scene = (p1Soul: boolean, p2Soul: boolean) => {
        const s = game(`q18040-${p1Soul}-${p2Soul}`)
        s.players.p1.soulCore = { zone: "reserve" }
        s.players.p2.soulCore = { zone: "reserve" }
        const target = put(s, "p1", VANILLA)
        s.players.p2.hand = [LINK]
        summon(s, "p1", SOUL, p1Soul ? { paySoulCoreFromReserve: true } : {})
        take(s, p2Soul)
        finish(s)
        return { link: find(s, "p2", LINK)!, target, s }
    }
    const only1 = scene(true, false)
    assert(only1.link.cores === 1 && only1.target.isRested, "Q18040：相手が[ソウルコア]で払っていても、自分が払っていなければ「使用していたら」は発揮しない")
    const only2 = scene(false, true)
    assert(only2.s.players.p2.soulCore?.zone === "trash" && only2.link.cores === 2 && !only2.target.isRested, "Q18040：リンクウの召喚コストに[ソウルコア]を使っていれば発揮する")
}
{
    const s = game("q18041")
    const armored = put(s, "p1", RED_ARMOR)
    s.players.p2.hand = [LINK]
    summon(s, "p1", RED_DESTROY, { cores: 2 })
    assert(asking(s), "Q18041：赤のスピリットの召喚時に確認が出る")
    take(s)
    finish(s)
    assert(!onField(s, "p1", armored), "Q18041：青のリンクウの効果として発揮するので、【装甲：赤】で防がれない")
}
{
    const s = game("q18042")
    s.players.p2.hand = [LINK]
    summon(s, "p1", BP_UP)
    take(s)
    finish(s)
    const link = find(s, "p2", LINK)!
    const origin = find(s, "p1", BP_UP)!
    assert(bpOf(s, "p2", link) === 15000 && bpOf(s, "p1", origin) === 5000, "Q18042：「このスピリットをBP+10000」はリンクウに掛かる")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, origin.instanceId)
    finish(s)
    assert(!onField(s, "p1", origin) && bpOf(s, "p2", link) === 15000, "Q18042：元のスピリットが破壊されても続く")
}
{
    const scene = (second: boolean) => {
        const s = game(`q18048-${second}`)
        s.players.p1.hand = [LINK]
        s.players.p2.hand = [LINK]
        summon(s, "p1", DRAW)
        assert(asking(s) && s.pendingChoice!.pid === "p2", "Q18048：まず相手が割り込める")
        take(s)
        assert(asking(s) && s.pendingChoice!.pid === "p1" && find(s, "p2", LINK) !== undefined, "Q18048：相手のリンクウの召喚が完了してから、自分も割り込める")
        if (second) take(s)
        else reply(s, "skip")
        finish(s)
        return s
    }
    const taken = scene(true)
    assert(find(taken, "p1", LINK) !== undefined && find(taken, "p2", LINK) !== undefined, "Q18048：先に出たリンクウは召喚されたまま")
    assert(taken.players.p1.hand.join() === VANILLA && taken.players.p2.hand.length === 0, "Q18048：最後に引き取った側だけがドローする")
    const kept = scene(false)
    assert(kept.players.p1.hand.join() === LINK && kept.players.p2.hand.join() === VANILLA, "Q18048：断れば、先に引き取った側が発揮する")
}

console.log("=== 8. 召喚時が2つ・途中の選択・ほかの召喚の経路 ===")
{
    const scene = (links: number, answers: Pick[]) => {
        const s = game(`two-${links}-${answers.length}`)
        s.players.p2.reserve = 30
        s.players.p1.reserve = 14
        s.players.p2.hand = Array.from({ length: links }, () => LINK)
        put(s, "p2", "BS10-062") // 星魂（2つ目の効果の対象）
        put(s, "p1", "BS10-062")
        s.players.p1.hand = [TWO]
        ok(s, "p1", { type: "summon", handIndex: 0 }, "召喚できる")
        let asked = 0
        for (let n = 0; s.pendingChoice && n < 20; n++) {
            if (asking(s)) {
                asked++
                reply(s, answers.shift() ?? "skip")
            } else reply(s)
        }
        return { s, asked, n: s.players.p2.field.spirits.filter((x) => x.cardId === LINK).length }
    }
    const both = scene(2, [{ option: TAKE }, { option: TAKE }])
    assert(both.asked === 2 && both.n === 2, `召喚時が2つなら、リンクウ2枚で1つずつ引き取れる（聞いた${both.asked}回・${both.n}体）`)
    const one = scene(1, [{ option: TAKE }])
    assert(one.asked === 1 && one.n === 1, "1枚なら、引き取れるのは1つ")
    const later = scene(1, ["skip", { option: TAKE }])
    assert(later.asked === 2 && later.n === 1, "1つ目を断っても、2つ目に割り込める（同じ効果には1回だけ聞く）")
}
{
    const s = game("resume")
    const small = put(s, "p1", VANILLA)
    const big = put(s, "p1", BIG)
    const big2 = put(s, "p1", BIG)
    s.players.p2.hand = [LINK, VANILLA]
    summon(s, "p1", PICK2)
    assert(asking(s), "選択のある召喚時に確認が出る")
    take(s)
    const pick1 = s.pendingChoice
    assert(pick1?.pid === "p2" && pick1.candidates.includes(small.instanceId), "引き取った側が対象を選ぶ")
    reply(s, { id: small.instanceId })
    for (let n = 0; s.pendingChoice && s.pendingChoice.candidates.length === 0 && n < 5; n++) reply(s)
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.candidates.includes(big2.instanceId), "選択の後も、続きを引き取った側が選ぶ")
    reply(s, { id: big2.instanceId })
    finish(s)
    assert(!onField(s, "p1", small) && !onField(s, "p1", big2) && onField(s, "p1", big), "途中の選択をはさんでも、引き取った効果を最後まで解決する")
    assert(s.players.p2.trashCards.includes(VANILLA) && s.resumeStack.length === 0, "手札の破棄は引き取った側。再開の残りは無い")
}
{
    const brave = game("brave")
    brave.players.p2.hand = [LINK]
    summon(brave, "p1", DRAW_BRAVE)
    finish(brave, "take")
    assert(find(brave, "p2", LINK) !== undefined && brave.players.p2.hand.length === 1 && brave.players.p1.hand.length === 0, "ブレイヴの召喚時も引き取れる")

    const free = game("effect-summon")
    free.players.p1.hand = [DRAW]
    free.players.p2.hand = [LINK]
    resolveAction(free, "p1", null, { type: "moveCards", from: "hand", count: 1, dest: "summon", pay: "free", pick: { cardType: "spirit" } })
    finish(free, "take")
    assert(find(free, "p1", DRAW) !== undefined && find(free, "p2", LINK) !== undefined && free.players.p2.hand.length === 1, "効果で手札から召喚したスピリットの召喚時も引き取れる")

    const trash = game("trash-summon")
    trash.players.p1.trashCards = [DRAW]
    trash.players.p2.hand = [LINK]
    resolveAction(trash, "p1", null, { type: "moveCards", from: "trash", count: 1, dest: "summon", pay: "free", pick: { cardType: "spirit" } })
    finish(trash, "take")
    assert(find(trash, "p1", DRAW) !== undefined && find(trash, "p2", LINK) !== undefined && trash.players.p2.hand.length === 1, "トラッシュから召喚したスピリットの召喚時も引き取れる")

    const silent = game("skip-on-summon")
    silent.players.p1.hand = [DRAW]
    silent.players.p2.hand = [LINK]
    resolveAction(silent, "p1", null, { type: "moveCards", from: "hand", count: 1, dest: "summon", pay: "free", skipOnSummon: true, pick: { cardType: "spirit" } })
    finish(silent, "take")
    assert(find(silent, "p2", LINK) === undefined && find(silent, "p1", DRAW) !== undefined, "召喚時効果が発揮されない召喚では聞かない")
}
{
    const toll = (life: number) => {
        const s = game(`life-toll-${life}`)
        put(s, "p1", LIFE_TOLL)
        s.players.p2.hand = [LINK]
        s.players.p2.life = life
        summon(s, "p1", DRAW)
        return s
    }
    const s = toll(5)
    assert(asking(s) && s.pendingChoice!.prompt.includes("ライフ"), "神皇の召喚にライフの代価が要るときは、確認文に書く")
    reply(s, { option: TAKE })
    assert(s.pendingChoice?.prompt.includes("置くコアの数") === true, "ライフの代価は確認文でまとめて聞き、もう一度は聞かない")
    finish(s)
    assert(s.players.p2.life === 4 && find(s, "p2", LINK) !== undefined, "引き取ると、ライフの代価も払う")
}

console.log("すべてのチェックに合格しました 🎉（part1966）")
