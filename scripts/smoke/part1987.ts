// smoke パート1987（CB04-u04：部品を足して書く9枚。処理順は docs/design/CB04_PLAN.md、部品は CB04_PARTS.md）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"
import type { CardType, Color, EffectAction } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { burstActivationBlockedFor } from "../../server/src/logic/keywords/burst"
import { changeSwapCandidates } from "../../shared/rules/handSwap"
import { instanceSymbolCount } from "../../shared/rules/symbols"

const C = (n: string): string => `CB04-${n}`
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000/4000）
const RED3 = "BS01-008" // メタルバーン（赤・コスト3・BP3000）
const GREEN4 = "BS05-024" // 用心棒アントマン（緑・コスト4・BP5000/7000）
const PURPLE6 = "BS02-023" // 双蛇ヒュドラム（紫・コスト6・BP4000）
const BLUE7 = "BS03-099" // 虎拳士タイガ（青・コスト7・BP5000）
const WHITE4 = "BS01-089" // デュアルキャノン・ベル（白・コスト4）
const RED7K = "SD42-CP07" // 仮面ライダー鎧武（赤・コスト7・仮面）
const DECADE = "SD42-006" // 仮面ライダーディケイド（赤・コスト4・仮面。アタック時なし）
const RYUKI = "SD42-002" // ディケイド龍騎（赤・コスト2・仮面）
const W_JOKER = "SD42-CP09" // 仮面ライダーW ジョーカージョーカー（紫・コスト4・仮面）
const BUILD = C("011") // 仮面ライダービルド ホークガトリングフォーム（赤/白・コスト3・仮面）
const DUAL = "P15-18" // マジックカードとしても扱うスピリットカード
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス）
const MAGIC = "BS01-121" // フレイムダンス（赤・マジック・コスト5）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const KYUKYOKU = C("X04") // ン・ダグバ・ゼバ（紫・アルティメット・究極）
const DOKE = C("063") // デネブ（白・ブレイヴ・道化）
const W_BRAVE = "BS15-058" // ダブル・キャメル（白・ブレイヴ・道化でない）

console.log("=== 前提: カードの機械確認 ===")
{
    const rows: [string, string, Color, number, CardType][] = [
        [VANILLA, "ロクケラトプス", "red", 1, "spirit"], [RED3, "メタルバーン", "red", 3, "spirit"], [GREEN4, "用心棒アントマン", "green", 4, "spirit"],
        [PURPLE6, "双蛇ヒュドラム", "purple", 6, "spirit"], [BLUE7, "虎拳士タイガ", "blue", 7, "spirit"], [WHITE4, "デュアルキャノン・ベル", "white", 4, "spirit"],
        [NEXUS, "燃えさかる戦場", "red", 3, "nexus"], [MAGIC, "フレイムダンス", "red", 5, "magic"], [ULT, "アルティメット・ドラグサウルス", "red", getCard(ULT).cost, "ultimate"],
        [KYUKYOKU, "ン・ダグバ・ゼバ", "purple", 8, "ultimate"], [DOKE, "デネブ", "white", 4, "brave"], [W_BRAVE, "ダブル・キャメル", "white", 4, "brave"],
    ]
    for (const [id, name, color, cost, type] of rows) {
        const c = getCard(id)
        assert(c.name === name && c.colors[0] === color && (type === "nexus" || c.cost === cost) && c.type === type, `${id} は${name}（${color}・${type}）`)
    }
    for (const id of [RED7K, DECADE, RYUKI, W_JOKER, BUILD]) assert(getCard(id).family.includes("仮面"), `${id} は仮面`)
    assert(getCard(W_JOKER).name.includes("W") && getCard(BUILD).name.includes("ビルド") && getCard(DUAL).effect.includes("マジックカードとしても扱う"), "名前・兼用カード")
    assert(getCard(DOKE).family.includes("道化") && !getCard(W_BRAVE).family.includes("道化") && getCard(KYUKYOKU).family.includes("究極"), "道化・究極")
}

type Pick = "skip" | "auto" | { id: string } | { option: string } | { card: number }

function game(seed: string, interactive = false): GameState {
    const s = createGame(`1987-${seed}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 12
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.trashCards = []
        p.soulCore = null
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    const f = s.players[pid].field
    const type = getCard(cardId).type
    ;(type === "ultimate" ? f.ultimates : type === "nexus" ? f.nexuses : f.spirits).push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, host: CardInstance, cardId: string): CardInstance {
    const b = createInstance(cardId, s.turn, 0)
    attachBrave(s, "p1", host, b, { summoned: true })
    refreshLevelAsOverrides(s)
    return b
}

const onField = (s: GameState, pid: PlayerId, inst: CardInstance): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates, ...s.players[pid].field.nexuses].some((x) => x.instanceId === inst.instanceId)

function ok(s: GameState, pid: PlayerId, action: GameAction, label: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label}（${err ?? "ok"}）`)
}

// 選択待ちに picks を順に答え、尽きたら先頭の候補で答える
function answer(s: GameState, ...picks: Pick[]): void {
    for (let n = 0; s.pendingChoice && n < 60; n++) {
        const c = s.pendingChoice
        const p = picks.shift()
        const a: Extract<GameAction, { type: "resolveChoice" }> = { type: "resolveChoice" }
        if (p === "skip") {
            // 何も付けない＝選ばない
        } else if (p && p !== "auto") Object.assign(a, "id" in p ? { instanceId: p.id } : "option" in p ? { option: p.option } : { cardIndex: p.card })
        else if (c.orderPick) a.order = [...c.orderPick.keys]
        else if (c.kind === "target") a.instanceId = c.candidates.find((id) => !c.selectedIds?.includes(id))!
        else if (c.kind === "option") a.option = c.options![0]!
        else a.cardIndex = c.cardIndices!.find((i) => !c.selectedCardIndices?.includes(i))!
        const err = handleAction(s, c.pid, a)
        if (err !== null) {
            assert(false, `選択「${c.prompt}」に答えられる（${err}）`)
            break
        }
    }
    assert(s.pendingChoice === null, "選択待ちが残らない")
}

// pid のアタック宣言（『アタック時』の解決まで。対話なら picks で答える）
function attack(s: GameState, inst: CardInstance, picks: Pick[] = [], pid: PlayerId = "p1"): void {
    s.turnPlayer = pid
    s.phase = "attack"
    ok(s, pid, { type: "attack", instanceId: inst.instanceId }, `${getCard(inst.cardId).name}でアタックできる`)
    answer(s, ...picks)
}

function passUntil(s: GameState, done: () => boolean): void {
    for (let i = 0; i < 8 && !done() && !s.pendingChoice; i++) handleAction(s, s.priorityPlayer, { type: "pass" })
}
const closeFlash = (s: GameState): void => passUntil(s, () => !s.isFlashTiming || s.battle === null)

// フラッシュを閉じてブロックせずライフで受ける
function hit(s: GameState, defender: PlayerId = "p2"): void {
    closeFlash(s)
    ok(s, defender, { type: "takeLife" }, "ライフで受ける")
}
function block(s: GameState, blocker: CardInstance, pid: PlayerId = "p2"): void {
    closeFlash(s)
    ok(s, pid, { type: "block", instanceId: blocker.instanceId }, "ブロックできる")
}

// p1 の base でアタックし、相手のパスの後に top を《煌臨》する
function kourin(s: GameState, base: CardInstance, top: string, ...picks: Pick[]): string | null {
    s.players.p1.hand.push(top)
    s.players.p1.soulCore = { zone: "reserve" }
    attack(s, base)
    ok(s, "p2", { type: "pass" }, "相手がパスする")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: s.players.p1.hand.length - 1, targetInstanceId: base.instanceId })
    answer(s, ...picks)
    return err
}

const byOpp = (s: GameState, action: EffectAction, target: CardInstance, color: Color = "purple", type: CardType = "spirit"): void => {
    const aimed = { ...action, filter: { ...("filter" in action ? (action.filter as object) : {}), instanceIn: [target.instanceId] } } as EffectAction
    resolveAction(s, "p2", null, { type: "sequence", actions: [aimed, { type: "settleDerived" }] }, target.instanceId, [color], type)
}
const DESTROY: EffectAction = { type: "destroy", count: 1 }

function summonMain(s: GameState, id: string, cores: number, ...picks: Pick[]): CardInstance {
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.hand.push(id)
    ok(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores }, `${getCard(id).name}を召喚する`)
    answer(s, ...picks)
    return s.players.p1.field.spirits.find((x) => x.cardId === id)!
}

const bottomOf = (s: GameState, pid: PlayerId, n: number): string[] => s.players[pid].deck.slice(-n)
// 相手・観戦者に届く画面の情報に、隠れているカードの番号が入っていない（ログの文面も含めて見る）
const hiddenFrom = (s: GameState, id: string): boolean =>
    !JSON.stringify(viewFor(s, { kind: "player", pid: "p2" })).includes(id) && !JSON.stringify(viewFor(s, { kind: "spectator", bottom: "p1", shownHands: [] })).includes(id)
const deploy = (s: GameState, id: string, ...picks: Pick[]): void => {
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.hand = [id]
    ok(s, "p1", { type: "setNexus", handIndex: 0 }, `${getCard(id).name}を配置する`)
    answer(s, ...picks)
}
const activate = (s: GameState, inst: CardInstance, effectId: string): string | null => handleAction(s, "p1", { type: "activateAbility", instanceId: inst.instanceId, effectId })

console.log("=== 035 サイクロンジョーカーエクストリーム ===")
{
    for (const [id, can] of [[DECADE, true], [RYUKI, false], [GREEN4, false]] as const) {
        const s = game(`035-e1-${id}`)
        assert((kourin(s, put(s, "p1", id), C("035")) === null) === can, `035：${getCard(id).name}に${can ? "重ねられる" : "重ねられない"}`)
    }
    const o = game("035-opp-turn")
    const guard = put(o, "p1", DECADE)
    o.players.p1.hand = [C("035")]
    o.players.p1.soulCore = { zone: "reserve" }
    attack(o, put(o, "p2", VANILLA), [], "p2")
    ok(o, "p1", { type: "kourin", handIndex: 0, targetInstanceId: guard.instanceId }, "035：相手のアタックステップでも重ねられる")

    const rows: [string, string[], number, number][] = [
        ["スピリット2枚とマジック1枚", [RED3, GREEN4, MAGIC], 2, 1],
        ["マジックとしても扱うスピリット1枚（Q13081）", [DUAL], 1, 0],
        ["ネクサスとブレイヴ", [NEXUS, DOKE], 0, 2],
        ["手札なし", [], 0, 0],
    ]
    for (const [label, hand, tired, cores] of rows) {
        for (const interactive of [false, true]) {
            const s = game(`035-e2-${label}-${interactive}`, interactive)
            const base = put(s, "p1", DECADE)
            const foes = [put(s, "p2", VANILLA), put(s, "p2", PURPLE6), put(s, "p2", ULT)]
            s.players.p2.hand = [...hand]
            assert(kourin(s, base, C("035")) === null, "035：重ねる")
            assert(foes.filter((x) => x.isRested).length === tired && base.cores === 1 + cores, `035：${label}→${tired}体疲労・コア+${cores}`)
            if (hand.length > 0) {
                const mine = JSON.stringify(viewFor(s, { kind: "player", pid: "p1" }))
                const watch = JSON.stringify(viewFor(s, { kind: "spectator", bottom: "p1", shownHands: [] }))
                assert(hand.every((id) => mine.includes(id) && !watch.includes(id)), "035：使った側だけが内容を見る（観戦者には届かない）")
                assert(hand.every((id) => !s.log.some((l) => JSON.stringify(l).includes(getCard(id).name) && JSON.stringify(l).includes("見"))), "035：ログにカード名を出さない")
            }
        }
    }

    for (const [label, origin, cores, tired, can] of [
        ["Wを破棄", W_JOKER, 2, true, true], ["Wが無い", DECADE, 2, true, false], ["Lv1", W_JOKER, 1, true, false], ["疲労状態の相手がいない", W_JOKER, 2, false, false],
    ] as const) {
        const s = game(`035-e3-${label}`, true)
        const me = put(s, "p1", C("035"), cores)
        me.kourinOrigins = [origin]
        const foe = put(s, "p2", PURPLE6, 1, tired)
        attack(s, me)
        handleAction(s, "p2", { type: "pass" })
        const err = activate(s, me, "CB04-035-e3")
        answer(s)
        assert(onField(s, "p2", foe) === !can && (can ? bottomOf(s, "p2", 1)[0] === PURPLE6 && s.players.p1.trashCards.includes(W_JOKER) && (me.kourinOrigins ?? []).length === 0 : me.kourinOrigins?.length === 1), `035：フラッシュ（${label}）は${can ? "デッキの下に戻す" : "使えない"}（${err ?? "ok"}）`)
    }
}

console.log("=== 055 クローズチャージ ===")
{
    const setup = (seed: string, atk: string, interactive: boolean): { s: GameState; me: CardInstance; foes: CardInstance[] } => {
        const s = game(seed, interactive)
        placeBurst(s, "p1", C("055"))
        return { s, me: put(s, "p1", atk, 3), foes: [RED3, GREEN4, PURPLE6, BLUE7].map((id) => put(s, "p2", id)) }
    }
    for (const atk of [BUILD, C("051")]) {
        const { s, me, foes } = setup(`055-now-${atk}`, atk, true)
        s.turnPlayer = "p1"
        s.phase = "attack"
        const before = s.players.p1.hand.length
        ok(s, "p1", { type: "attack", instanceId: me.instanceId }, "055：アタック宣言")
        assert(s.pendingChoice?.pid === "p1" && s.players.p1.hand.length === before, `055：${getCard(atk).name}の『アタック時』より先に発動するか聞く（Q13129）`)
        assert(hiddenFrom(s, C("055")), "055：確認の間、伏せたカードは相手と観戦者に分からない")
        answer(s)
        assert(foes.map((x) => onField(s, "p2", x)).join() === "false,false,false,true", "055：コスト6以下3体を破壊し、コスト7は残る")
        assert(s.players.p1.burst === null && s.players.p1.field.spirits.some((x) => x.cardId === C("055")), "055：続けてコストを払わず召喚する")
        assert(s.battle?.attackerInstanceId === me.instanceId, "055：再開してアタックが続く")
        assert(s.players.p1.hand.length === before + (atk === C("051") ? 1 : 0), "055：後回しになった『アタック時』は1回だけ解決する")
        hit(s)
        assert(s.players.p2.life === 4, "055：ライフを減らすところまで進む")
    }
    const no = setup("055-skip", BUILD, true)
    no.s.turnPlayer = "p1"
    no.s.phase = "attack"
    ok(no.s, "p1", { type: "attack", instanceId: no.me.instanceId }, "055：アタック宣言")
    answer(no.s, "skip")
    assert(no.s.players.p1.burst === C("055") && no.foes.every((x) => onField(no.s, "p2", x)) && no.s.battle !== null && hiddenFrom(no.s, C("055")), "055：断るとセットしたまま、アタックは続く")

    for (const atk of [DECADE, VANILLA]) {
        const x = setup(`055-other-${atk}`, atk, true)
        attack(x.s, x.me)
        assert(x.s.players.p1.burst === C("055"), `055：${getCard(atk).name}のアタックでは発動できない`)
    }
    const auto = setup("055-auto", BUILD, false)
    attack(auto.s, auto.me)
    assert(auto.s.players.p1.burst === null && auto.foes.filter((x) => onField(auto.s, "p2", x)).length === 1, "055：非対話でも発動する")

    const life = game("055-life", true)
    placeBurst(life, "p1", C("055"))
    const kept = put(life, "p2", BLUE7)
    const low = put(life, "p2", RED3)
    attack(life, put(life, "p2", VANILLA), [], "p2")
    hit(life, "p1")
    answer(life)
    assert(life.players.p1.burst === null && !onField(life, "p2", low) && onField(life, "p2", kept) && life.players.p1.field.spirits.some((x) => x.cardId === C("055")), "055：ライフ減少後にも発動する")

    for (const [label, cores, reserve, can] of [["Lv2", 3, 9, true], ["Lv2・残りが1個", 3, 6, false], ["Lv1", 1, 6, true]] as const) {
        const s = game(`055-e2-${label}`)
        put(s, "p1", C("055"), cores)
        attack(s, put(s, "p1", VANILLA))
        const cost = 5
        s.players.p2.hand = [MAGIC]
        s.players.p2.reserve = reserve
        const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        answer(s)
        assert((err === null) === can && (!can || s.players.p2.trashCores === cost + (cores === 3 ? 2 : 0)), `055：${label}、相手のマジックは${can ? "使える" : "使えない"}（トラッシュのコア${s.players.p2.trashCores}・${err ?? "ok"}）`)
    }
}

console.log("=== 058 プリズムビッカー ===")
{
    for (const [label, top, base, n] of [["緑", C("035"), DECADE, 3], ["緑でない", C("046"), WHITE4, 0]] as const) {
        for (const interactive of [false, true]) {
            const s = game(`058-e1-${label}-${interactive}`, interactive)
            s.players.p1.hand = [C("058"), C("058"), C("058")]
            s.players.p1.reserve = 12
            assert(kourin(s, put(s, "p1", base), top) === null, "058：煌臨する")
            const out = [...s.players.p1.field.spirits, ...s.players.p1.field.combinedBraves].filter((x) => x.cardId === C("058")).length
            assert(out === n && s.players.p1.hand.length === 3 - n, `058：${label}のスピリットの煌臨で${n}枚召喚（Q20991。${out}枚）`)
        }
    }
    const no = game("058-skip", true)
    no.players.p1.hand = [C("058")]
    // 1つ目は、煌臨時の効果とどちらを先に解決するかの順番
    assert(kourin(no, put(no, "p1", DECADE), C("035"), "auto", "skip") === null && no.players.p1.hand.includes(C("058")), "058：召喚しないことを選べる")

    for (const [label, hostId, combined, symbols] of [["エクストリームと合体", C("035"), true, 1], ["別のスピリットと合体", GREEN4, true, 0], ["合体していない", C("035"), false, 0]] as const) {
        const s = game(`058-e2-${label}`)
        const host = put(s, "p1", hostId)
        placeBurst(s, "p2", C("043"))
        const alone = instanceSymbolCount(host)
        if (combined) combine(s, host, C("058"))
        else put(s, "p1", C("058"))
        const calm = instanceSymbolCount(host)
        assert(!burstActivationBlockedFor(s, "p2", C("043")), "058：アタックしていなければバーストは止まらない")
        attack(s, host)
        assert(burstActivationBlockedFor(s, "p2", C("043")) === combined, `058：${label}、アタック中の相手のバーストは${combined ? "発動できない" : "発動できる"}`)
        assert(instanceSymbolCount(host) - calm === symbols && calm >= alone, `058：${label}、アタック中のシンボル+${symbols}`)
    }
    for (const combined of [true, false]) {
        const s = game(`058-e4-${combined}`)
        const host = put(s, "p1", GREEN4)
        if (combined) combine(s, host, C("058"))
        const bp = effectiveBp(s, "p1", host)
        attack(s, put(s, "p2", VANILLA), [], "p2")
        const calm = effectiveBp(s, "p1", host)
        block(s, host, "p1")
        assert(calm === bp && effectiveBp(s, "p1", host) - bp === (combined ? 5000 : 0), `058：${combined ? "合体中のブロックでBP+5000" : "合体していなければ増えない"}`)
    }
}

console.log("=== 065 カイゾクハッシャー ===")
{
    for (const [label, host, foe, gone] of [
        ["ビルドの赤", BUILD, RED3, true], ["ビルドの白", BUILD, WHITE4, true], ["ブレイヴの青", BUILD, BLUE7, true], ["どの色でもない", BUILD, GREEN4, false], ["ビルドでない", DECADE, RED3, false],
    ] as const) {
        const s = game(`065-e2-${label}`, true)
        const me = put(s, "p1", host)
        combine(s, me, C("065"))
        const x = put(s, "p2", foe)
        attack(s, me)
        assert(onField(s, "p2", x) === !gone, `065：${label}は${gone ? "破壊する（Q20998）" : "破壊しない"}`)
    }
    const alone = game("065-alone")
    const foe = put(alone, "p2", RED3)
    put(alone, "p1", C("065"))
    attack(alone, put(alone, "p1", BUILD))
    assert(onField(alone, "p2", foe), "065：スピリット状態では発揮しない")
    for (const [brave, can] of [[C("065"), true], [W_BRAVE, false]] as const) {
        const s = game(`065-e1-${brave}`)
        const host = put(s, "p1", DECADE)
        combine(s, host, brave)
        attack(s, host)
        assert(changeSwapCandidates(s, "p1", BUILD, { family: "仮面", cost: { max: 6 } }).some((x) => x.instanceId === host.instanceId) === can, `065：${getCard(brave).name}との合体中、【チェンジ】で${can ? "コスト4として入れ替えられる" : "コスト8のまま入れ替えられない"}`)
    }
}

console.log("=== 068 地球の本棚 ===")
{
    for (const interactive of [false, true]) {
        const s = game(`068-e1-${interactive}`, interactive)
        s.players.p1.deck.unshift(W_JOKER, C("029"), C("035"))
        deploy(s, C("068"), ...(interactive ? [{ option: "発動する" }, { card: 0 }] as Pick[] : []))
        const [taken, left] = interactive ? [W_JOKER, C("035")] : [C("035"), W_JOKER] // 非対話はコストの大きい方
        assert(s.players.p1.hand.join() === [taken, C("029")].join() && s.players.p1.trashCards.join() === left, `068：Wとアクセルを1枚ずつ加え、残りは破棄（手札 ${s.players.p1.hand.join()}）`)
    }
    const no = game("068-skip", true)
    deploy(no, C("068"), "skip")
    assert(no.players.p1.deck.length === 40 && no.players.p1.trashCards.length === 0, "068：オープンしないことを選べる")

    for (const [label, base, cores, top, can] of [
        ["コスト4の仮面（Q23744）", DECADE, 2, C("X05"), true], ["コスト2の仮面", RYUKI, 2, C("X05"), false], ["仮面でない", GREEN4, 2, C("X05"), false], ["Lv1", DECADE, 0, C("X05"), false], ["Wを含まないカード", DECADE, 2, C("049"), false],
    ] as const) {
        const s = game(`068-e2-${label}`)
        put(s, "p1", C("068"), cores)
        const plain = game(`068-e2-plain-${label}`)
        assert((kourin(s, put(s, "p1", base), top) === null) === can, `068：${label}に${getCard(top).name}を${can ? "重ねられる" : "重ねられない"}`)
        if (can) assert(kourin(plain, put(plain, "p1", base), top) !== null, "068：このネクサスが無ければ重ねられない")
    }
    const o = game("068-opp")
    put(o, "p1", C("068"), 2)
    const guard = put(o, "p1", DECADE)
    o.players.p1.hand = [C("X05")]
    o.players.p1.soulCore = { zone: "reserve" }
    attack(o, put(o, "p2", VANILLA), [], "p2")
    assert(handleAction(o, "p1", { type: "kourin", handIndex: 0, targetInstanceId: guard.instanceId }) !== null, "068：相手のアタックステップではコストは増えない")
}

console.log("=== 070 デンライナー ===")
{
    for (const interactive of [false, true]) {
        const s = game(`070-e1-${interactive}`, interactive)
        s.players.p1.deck.unshift(DOKE, W_BRAVE, DOKE, VANILLA, "BS03-009")
        deploy(s, C("070"))
        const t = s.players.p1.tegamoto.filter((x) => x === DOKE).length
        assert(t === 2 && s.players.p1.tegamoto.length === 2 && s.players.p1.trashCards.length === 3, `070：道化のブレイヴ2枚を手元に置き、残り3枚は破棄（手元${s.players.p1.tegamoto.length}・トラッシュ${s.players.p1.trashCards.length}）`)
    }
    const no = game("070-skip", true)
    deploy(no, C("070"), "skip")
    assert(no.players.p1.deck.length === 40, "070：オープンしないことを選べる")

    const HAND: EffectAction = { type: "return", to: "hand", count: 1 }
    const BOTTOM: EffectAction = { type: "return", to: "deckBottom", count: 1 }
    const DEPLETE: EffectAction = { type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 9 }
    const where = (s: GameState, id: string): string => {
        const p = s.players.p1
        return p.tegamoto.includes(id) ? "手元" : p.trashCards.includes(id) ? "トラッシュ" : p.hand.includes(id) ? "手札" : p.deck.at(-1) === id || p.deck[0] === id ? "デッキ" : [...p.field.spirits, ...p.field.combinedBraves].some((x) => x.cardId === id) ? "場" : "無い"
    }
    const TO: Pick = { option: "手元に置く" }
    const ways = [["破壊", DESTROY, "トラッシュ"], ["消滅", DEPLETE, "トラッシュ"], ["手札に戻す", HAND, "手札"], ["デッキの下に戻す", BOTTOM, "デッキ"]] as const

    // スピリット状態のブレイヴ（Q23746）
    for (const [way, action, normal] of ways) {
        for (const [label, brave, cores, interactive, dest] of [
            ["Lv2", DOKE, 1, false, "手元"], ["Lv2・対話", DOKE, 1, true, "手元"], ["Lv1", DOKE, 0, true, normal], ["道化でない", W_BRAVE, 1, true, normal],
        ] as const) {
            const s = game(`070-e2-${way}-${label}`, interactive)
            put(s, "p1", C("070"), cores)
            const b = put(s, "p1", brave, 1)
            byOpp(s, action, b)
            answer(s)
            assert(where(s, brave) === dest && !onField(s, "p1", b), `070：スピリット状態を${way}（${label}）→${dest}（${where(s, brave)}）`)
        }
        const s = game(`070-e2-no-${way}`, true)
        put(s, "p1", C("070"), 1)
        byOpp(s, action, put(s, "p1", DOKE, 1))
        assert(s.pendingChoice?.pid === "p1", `070：${way}で持ち主に聞く`)
        const decline = s.pendingChoice?.options?.find((o) => o !== "手元に置く" && /ない/.test(o))
        answer(s, decline !== undefined ? { option: decline } : "skip")
        assert(where(s, DOKE) === normal, `070：断ると${normal}へ（${way}。${where(s, DOKE)}）`)
    }
    // 合体スピリットと一緒に離れる（Q23747）
    for (const [way, action, normal] of ways) {
        for (const [label, brave, cores, interactive, picks, dest] of [
            ["手元に置く", DOKE, 1, true, [TO], "手元"], ["残す", DOKE, 1, true, [{ option: "残す" }], "場"], ["断る", DOKE, 1, true, ["skip"], normal],
            ["Lv1で断る", DOKE, 0, true, ["skip"], normal], ["道化でない", W_BRAVE, 1, true, ["skip"], normal], ["非対話はコアを置いて残す", DOKE, 1, false, [], "場"],
        ] as const) {
            const s = game(`070-e3-${way}-${label}`, interactive)
            put(s, "p1", C("070"), cores)
            const host = put(s, "p1", GREEN4, 1)
            combine(s, host, brave)
            byOpp(s, action, host)
            const offered = s.pendingChoice?.options?.includes("手元に置く") ?? false
            if (interactive) assert(offered === (brave === DOKE && cores === 1), `070：合体元を${way}（${label}）、手元に置く選択肢が${offered ? "出る" : "出ない"}`)
            answer(s, ...(picks as readonly Pick[]))
            const got = where(s, brave)
            assert(!onField(s, "p1", host) && (got === dest || (dest === "デッキ" && s.players.p1.deck.slice(-2).includes(brave))), `070：合体元を${way}（${label}）→${dest}（${got}）`)
        }
    }
    // コアを置けなくても手元には置ける
    for (const interactive of [true, false]) {
        const s = game(`070-nocore-${interactive}`, interactive)
        put(s, "p1", C("070"), 1).cores = 1
        const host = put(s, "p1", GREEN4, 1)
        combine(s, host, DOKE)
        s.players.p1.reserve = 0
        byOpp(s, { type: "removeCores", from: ["spirit"], to: "void", target: "one", count: 1 } as EffectAction, host)
        if (interactive) answer(s, TO)
        assert(where(s, DOKE) === "手元", `070：コアを置けないときも手元に置ける（${interactive ? "対話" : "非対話"}。${where(s, DOKE)}）`)
    }
    // バトルのBP比べで合体元ごと破壊される
    const bt = game("070-battle", true)
    put(bt, "p1", C("070"), 1)
    const host = put(bt, "p1", GREEN4, 1)
    combine(bt, host, DOKE)
    const wall = put(bt, "p2", KYUKYOKU, 1)
    attack(bt, host)
    block(bt, wall)
    closeFlash(bt)
    answer(bt, TO)
    assert(where(bt, DOKE) === "手元" && bt.battle === null, `070：バトルで破壊されても手元に置ける（${where(bt, DOKE)}）`)

    // 自分の効果で離れるときは置けない
    for (const combined of [true, false]) {
        const s = game(`070-own-${combined}`, true)
        put(s, "p1", C("070"), 1)
        const t = put(s, "p1", combined ? GREEN4 : DOKE, 1)
        if (combined) combine(s, t, DOKE)
        resolveAction(s, "p1", null, { type: "destroy", count: 1, side: "own", filter: { instanceIn: [t.instanceId] } }, undefined, ["red"], "spirit")
        assert(!(s.pendingChoice?.options ?? []).includes("手元に置く"), `070：自分の効果で破壊（${combined ? "合体中" : "スピリット状態"}）では聞かれない`)
        answer(s, "skip")
        assert(where(s, DOKE) === "トラッシュ", "070：自分の効果ならトラッシュへ")
    }

    // ブレイヴだけを破壊・手札に戻す（合体元は残る）
    for (const [way, action, normal] of [
        ["破壊", { type: "destroyBrave" }, "トラッシュ"], ["手札に戻す", { type: "return", to: "hand", count: 1, target: "opponentBrave" }, "手札"],
        ["デッキの下に戻す", { type: "return", to: "deckBottom", count: 1, target: "opponentBrave" }, "デッキ"], ["デッキの上に戻す", { type: "return", to: "deckTop", count: 1, target: "opponentBrave" }, "デッキ"],
    ] as const) {
        for (const [label, picks, interactive, dest] of [["手元に置く", [TO], true, "手元"], ["断る", ["skip"], true, normal], ["非対話", [], false, "手元"]] as const) {
            const s = game(`070-only-${way}-${label}`, interactive)
            put(s, "p1", C("070"), 1)
            const h = put(s, "p1", GREEN4, 1)
            combine(s, h, DOKE)
            resolveAction(s, "p2", null, { type: "sequence", actions: [action as EffectAction, { type: "settleDerived" }] }, undefined, ["purple"], "spirit")
            answer(s, ...(picks as readonly Pick[]))
            assert(onField(s, "p1", h) && (h.braveRefs ?? []).length === 0 && where(s, DOKE) === dest, `070：ブレイヴだけを${way}（${label}）→${dest}（${where(s, DOKE)}）`)
        }
    }
}

console.log("=== 071 時の分岐点 ===")
{
    const TOP = [GREEN4, PURPLE6, RED3]
    const draw = (seed: string, count: number, interactive: boolean, cores = 0): GameState => {
        const s = game(seed, interactive)
        for (let i = 0; i < count; i++) put(s, "p1", C("071"), cores)
        s.players.p1.deck.unshift(...TOP)
        s.turnPlayer = "p1"
        runTurnStart(s)
        return s
    }
    for (const count of [1, 2]) {
        const s = draw(`071-${count}`, count, true)
        assert(s.pendingChoice?.pid === "p1" && s.players.p1.hand.length === 0, "071：ドローの前に使うか聞く")
        answer(s, { option: s.pendingChoice!.options?.[0] ?? "" })
        assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === GREEN4, `071：${count}つ配置していても1枚だけ手札に加わる（Q23748。${s.players.p1.hand.join()}）`)
    }
    for (const [where, second, deckTop, deckBottom] of [["デッキの下", { card: 0 }, RED3, GREEN4], ["デッキの上", "skip", GREEN4, VANILLA]] as const) {
        const s = draw(`071-pick-${where}`, 1, true)
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        assert(s.pendingChoice?.cardIndices?.join() === "0,1" && s.pendingChoice.optional === false, "071：2枚から手札に加える1枚を選ぶ")
        const other = viewFor(s, { kind: "player", pid: "p2" })
        assert(!JSON.stringify(other.pendingChoice ?? {}).includes(GREEN4) && !JSON.stringify(other.pendingChoice ?? {}).includes(PURPLE6), "071：見ている内容は相手に届かない")
        assert(hiddenFrom(s, PURPLE6), "071：相手にも観戦者にも分からない")
        answer(s, { card: 1 }, second)
        assert(s.players.p1.hand.join() === PURPLE6 && s.players.p1.deck[0] === deckTop && s.players.p1.deck.at(-1) === deckBottom, `071：選んだ1枚を手札に、残りは${where}へ`)
        assert(!s.log.some((l) => JSON.stringify(l).includes(getCard(PURPLE6).name)), "071：ログにカード名を出さない")
    }
    const no = draw("071-skip", 1, true)
    answer(no, "skip")
    assert(no.players.p1.hand.join() === GREEN4 && no.players.p1.deck[0] === PURPLE6, "071：使わなければ通常どおりドローする")
    const auto = draw("071-auto", 2, false)
    assert(auto.players.p1.hand.length === 1, "071：非対話でも1枚だけ加わる")

    // 召喚するとき、このネクサスのシンボルは白3つ
    for (const [label, id, cores, phase, reduced] of [["仮面のスピリット", C("045"), 2, "main", 3], ["Lv1", C("045"), 1, "main", 1], ["対象でない系統", "BS19-041", 2, "main", 1]] as const) {
        const s = game(`071-e2-${label}`)
        put(s, "p1", C("071"), cores)
        s.phase = phase
        s.turnPlayer = "p1"
        s.players.p1.hand = [id]
        const card = getCard(id)
        const whites = card.reduction.filter((c) => c === "white").length
        ok(s, "p1", { type: "summon", handIndex: 0, cores: 1 }, `071：${card.name}を召喚する`)
        answer(s)
        const paid = s.players.p1.trashCores
        assert(paid === card.cost - Math.min(reduced, whites), `071：${label}は${Math.min(reduced, whites)}つ軽減（支払い${paid}）`)
    }
}

console.log("=== X05 ゴールドエクストリーム ===")
{
    for (const [id, can] of [[RED7K, true], [BLUE7, true], [PURPLE6, false]] as const) {
        const s = game(`X05-e1-${id}`)
        assert((kourin(s, put(s, "p1", id), C("X05")) === null) === can, `X05：コスト${getCard(id).cost}に${can ? "重ねられる" : "重ねられない"}`)
    }
    for (const [label, origins, bonus] of [["【煌臨中】のスピリットに重ねる", [DECADE], true], ["煌臨元が無いスピリットに重ねる", [], false]] as const) {
        for (const interactive of [false, true]) {
            const s = game(`X05-e3-${label}-${interactive}`, interactive)
            const base = put(s, "p1", C("035"))
            if (origins.length > 0) base.kourinOrigins = [...origins]
            const tired = [put(s, "p2", RED3, 1, true), put(s, "p2", BLUE7, 1, true)]
            const fresh = put(s, "p2", GREEN4)
            const ult = put(s, "p2", ULT, 1, true)
            assert(kourin(s, base, C("X05")) === null, "X05：重ねる")
            assert(tired.every((x) => !onField(s, "p2", x)) && onField(s, "p2", fresh) && onField(s, "p2", ult), "X05：疲労状態のスピリットだけすべて戻す")
            assert([...bottomOf(s, "p2", 2)].sort().join() === [RED3, BLUE7].sort().join(), "X05：デッキの下に置く")
            assert(base.cores === (bonus ? 3 : 1) && s.players.p1.hand.length === (bonus ? 2 : 0), `X05：${label}→コア+${bonus ? 2 : 0}・${bonus ? 2 : 0}枚ドロー`)
        }
    }
    const s = game("X05-e2", true)
    const foe = put(s, "p2", RED3, 1, true)
    s.players.p1.reserve = 20
    const me = summonMain(s, C("X05"), 1)
    assert(me.cores === 1 && !onField(s, "p2", foe) && s.players.p1.hand.length === 0, "X05：召喚時は戻すだけ")

    for (const [label, cores, reserve, rested, can] of [["Lv2", 3, 3, true, true], ["Lv1", 1, 3, true, false], ["回復状態", 3, 3, false, false]] as const) {
        const g = game(`X05-e4-${label}`)
        const x = put(g, "p1", C("X05"), cores)
        const atk = rested ? x : put(g, "p1", VANILLA)
        attack(g, atk)
        handleAction(g, "p2", { type: "pass" })
        g.players.p1.reserve = reserve
        const err = handleAction(g, "p1", { type: "activateAbility", instanceId: x.instanceId, effectId: "CB04-X05-e4" })
        answer(g)
        assert((err === null) === can && (!can || (!x.isRested && g.players.p1.reserve === 0 && g.players.p1.trashCores === 3)), `X05：3コストで回復（${label}）は${can ? "できる" : "できない"}（${err ?? "ok"}）`)
    }
    const o = game("X05-opp")
    const x = put(o, "p1", C("X05"), 3, true)
    attack(o, put(o, "p2", VANILLA), [], "p2")
    assert(activate(o, x, "CB04-X05-e4") !== null, "X05：相手のアタックステップでは使えない")
}

console.log("=== XX01 クウガ アルティメットフォーム ===")
{
    for (const [label, id, life, can] of [["ライフ3", RED7K, 3, true], ["ライフ4（Q13147）", RED7K, 4, false], ["コスト4", DECADE, 3, false], ["アルティメット（Q13148）", ULT, 3, false]] as const) {
        const s = game(`XX01-e1-${label}`)
        s.players.p1.life = life
        assert((kourin(s, put(s, "p1", id), C("XX01")) === null) === can, `XX01：${label}では${can ? "重ねられる" : "重ねられない"}`)
    }
    const o = game("XX01-opp")
    o.players.p1.life = 3
    const base0 = put(o, "p1", RED7K)
    o.players.p1.hand = [C("XX01")]
    o.players.p1.soulCore = { zone: "reserve" }
    attack(o, put(o, "p2", VANILLA), [], "p2")
    assert(handleAction(o, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base0.instanceId }) !== null, "XX01：相手のアタックステップでは重ねられない")

    // 召喚条件と、召喚/煌臨時の全体破壊
    const far = game("XX01-life4")
    far.phase = "main"
    far.turnPlayer = "p1"
    far.players.p1.life = 4
    far.players.p1.hand = [C("XX01")]
    assert(handleAction(far, "p1", { type: "summon", handIndex: 0, cores: 1 }) !== null, "XX01：ライフ4では召喚できない")
    for (const way of ["summon", "kourin"] as const) {
        const s = game(`XX01-${way}`, true)
        s.players.p1.life = 3
        const base = put(s, "p1", RED7K)
        const own = put(s, "p1", VANILLA)
        const foes = [put(s, "p2", BLUE7), put(s, "p2", ULT)]
        const safe = put(s, "p2", KYUKYOKU)
        if (way === "summon") {
            s.phase = "main"
            s.turnPlayer = "p1"
            s.players.p1.hand = [C("XX01")]
            ok(s, "p1", { type: "summon", handIndex: 0, cores: 1 }, "XX01：ライフ3なら召喚できる")
            answer(s)
        } else assert(kourin(s, base, C("XX01")) === null, "XX01：重ねる")
        assert(!onField(s, "p1", own) && foes.every((x) => !onField(s, "p2", x)) && onField(s, "p2", safe), `XX01：${way === "summon" ? "召喚" : "煌臨"}時、究極を持たないものを両陣営とも破壊`)
        assert(s.players.p1.field.ultimates.some((x) => x.cardId === C("XX01")), "XX01：自身は残る")
    }

    for (const [label, cores, origins, foeId, can] of [
        ["【煌臨中】Lv4", 3, [RED7K], BLUE7, true], ["Lv3", 1, [RED7K], BLUE7, false], ["煌臨元が無い", 3, [], BLUE7, false], ["相手がアルティメットだけ", 3, [RED7K], ULT, false],
    ] as const) {
        const s = game(`XX01-e4-${label}`, true)
        const me = put(s, "p1", C("XX01"), cores)
        if (origins.length > 0) me.kourinOrigins = [...origins]
        const foe = put(s, "p2", foeId)
        attack(s, me)
        handleAction(s, "p2", { type: "pass" })
        const err = activate(s, me, "CB04-XX01-e4")
        answer(s)
        assert(onField(s, "p2", foe) === !can && me.isRested === !can, `XX01：フラッシュ（${label}）は${can ? "破壊して回復する" : "使えない"}（${err ?? "ok"}）`)
        if (can) {
            const more = put(s, "p2", BLUE7)
            handleAction(s, "p2", { type: "pass" })
            const again = activate(s, me, "CB04-XX01-e4")
            assert(again !== null && onField(s, "p2", more), "XX01：回復状態では破壊できない（Q13151）")
        }
    }
}

console.log("すべてのチェックに合格しました 🎉（part1987）")
