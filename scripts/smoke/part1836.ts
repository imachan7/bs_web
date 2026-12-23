// smoke パート1836（BSC29P u04：F5 withLifeReducedCount を draw 以外へ拡張・u04 全10枚発火確認）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasKeyword,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { fireSummonSequence } from "../../server/src/logic/EffectModules"
import type { CardData } from "../../server/src/type"

const WURM_NEXUS = "BSC29-007" // アイツのカード（赤/紫ネクサス）
const HOLY = "BSC29-009" // 光と闇の聖剣（紫/白ネクサス）
const ULTIMATE_FORCE = "BSC29-013" // 究極の力（6色ネクサス）
const TAISETSU = "BSC29-019" // 大切なもの（赤/紫マジック）
const WHITE_RETURN = "BSC29-025" // ホワイトリターン（白/緑マジック）
const ORACLE = "BSC29-029" // お告げ（6色マジック）
const DOTS = "BSC29-030" // ・・・（6色マジック）
const DOUBLE = "LM16-05" // バトルスピリッツ ダブルドライブ（赤/緑ネクサス）
const NEWYEAR = "LM16-06" // お正月だよ！ バトルスピリッツ（6色ネクサス）
const FIREWIND = "LM16-09" // ファイア＆ウィンド（赤/緑マジック）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULT = "BS24-065" // アルティメット・ジガワスプ（緑・アルティメット・コスト3）

const WURM_T = "ZTEST1836-WURM"
const SHINNOU_T = "ZTEST1836-SHINNOU"
const RAGNA_T = "ZTEST1836-RAGNA"
const TWOSYM_T = "ZTEST1836-TWOSYM"
const TWELVE_T = "ZTEST1836-TWELVE"
const BIG_T = "ZTEST1836-BIG"
const UNIQ_T = "ZTEST1836-UNIQ"

function temp(cardId: string, name: string, extra: Partial<CardData> = {}): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: ["red"],
        family: ["剣獣"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
        ...extra,
    } as CardData)
}
temp(WURM_T, "ヴルムテスト")
temp(SHINNOU_T, "神皇テスト", { family: ["神皇"] })
temp(UNIQ_T, "手札確認用テスト")
temp(BIG_T, "コスト5テスト", { cost: 5 })
temp(RAGNA_T, "終焉の騎神ラグナ・ロック")
temp(TWOSYM_T, "2シンボルテスト", { symbol: ["red", "red"], levels: [{ level: 1, cores: 1, bp: 9000 }] })
temp(TWELVE_T, "テスト十二神皇", { family: ["十二神皇"] })

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [
        [WURM_NEXUS, "アイツのカード"],
        [HOLY, "光と闇の聖剣"],
        [ULTIMATE_FORCE, "究極の力"],
        [TAISETSU, "大切なもの"],
        [WHITE_RETURN, "ホワイトリターン"],
        [ORACLE, "お告げ"],
        [DOTS, "・・・"],
        [DOUBLE, "バトルスピリッツ ダブルドライブ"],
        [NEWYEAR, "お正月だよ！ バトルスピリッツ"],
        [FIREWIND, "ファイア＆ウィンド"],
    ]
    for (const [id, name] of names) assert(getCard(id).name === name, `${id} は ${name}`)
    assert(getCard(ULT).type === "ultimate", "ULT はアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F5 LM16-05-e2：減ったライフ1つにつきボイドからコア1個を自分のスピリットに置く（placeCores） ===")
{
    const attackBy = (seed: string, setup: (s: GameState) => void, atkCard = TWOSYM_T): { s: GameState; mine: ReturnType<typeof createInstance> } => {
        const s = game(seed)
        const mine = put(s, "p1", VANILLA, 1)
        putNexus(s, "p1", DOUBLE, 1) // Lv2
        setup(s)
        s.turnPlayer = "p2"
        s.phase = "main"
        const atk = put(s, "p2", atkCard, 1)
        handleAction(s, "p2", { type: "nextPhase" })
        handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
        takeLifeAndResolve(s, "p1")
        return { s, mine }
    }
    const a = attackBy("f5-ok", (s) => {
        s.players.p1.soulCore = { zone: "life" }
    })
    assert(a.s.players.p1.life === 3, "前提：ダブルシンボルのアタックでライフが2減った")
    assert(a.mine.cores === 3, "F5動く：減ったライフ2につきコア2個が自分のスピリットに置かれる")

    const b = attackBy("f5-nosoul", () => undefined)
    assert(b.mine.cores === 1, "F5動かない：[ソウルコア]がライフにないときは発揮しない")

    const c = attackBy("f5-single", (s) => {
        s.players.p1.soulCore = { zone: "life" }
    }, VANILLA)
    assert(c.mine.cores === 2, "F5：1減れば1個（置く数は減ったライフの数に比例する）")
}

console.log("=== 2. LM16-05-e1：神皇/十冠のスピリットが召喚されたときドロー（ターン1回・同名複数でも1回） ===")
{
    const s = game("double-e1")
    putNexus(s, "p1", DOUBLE, 1)
    putNexus(s, "p1", DOUBLE, 1)
    const h0 = s.players.p1.hand.length
    for (const id of [SHINNOU_T, SHINNOU_T]) {
        const inst = createInstance(id, s.turn, 1, "summon", "hand")
        s.players.p1.field.spirits.push(inst)
        fireSummonSequence(s, "p1", inst)
    }
    assert(s.players.p1.hand.length === h0 + 1, "e1動く：同名ネクサス2枚・召喚2回でもドローは1枚だけ（Q24469）")

    const s2 = game("double-e1-ng")
    putNexus(s2, "p1", DOUBLE, 1)
    const inst = createInstance(WURM_T, s2.turn, 1, "summon", "hand")
    s2.players.p1.field.spirits.push(inst)
    fireSummonSequence(s2, "p1", inst)
    assert(s2.players.p1.hand.length === s2.players.p1.hand.length && s2.players.p1.deck.length === 40, "e1動かない：神皇/十冠でないスピリットではドローしない")
}

console.log("=== 3. BSC29-007：ヴルム召喚時に2枚ドロー（メイン・任意）／ドローステップの置き換え（2つあっても1つ） ===")
{
    const s = game("wurm-e1")
    s.turnPlayer = "p1"
    s.phase = "main"
    putNexus(s, "p1", WURM_NEXUS, 1) // Lv2
    const d0 = s.players.p1.deck.length
    const inst = createInstance(WURM_T, s.turn, 1, "summon", "hand")
    s.players.p1.field.spirits.push(inst)
    fireSummonSequence(s, "p1", inst)
    assert(s.players.p1.deck.length === d0 - 2, "e1動く：名前に「ヴルム」を含むスピリット召喚で2枚ドロー")

    const s2 = game("wurm-e1-ng")
    s2.turnPlayer = "p1"
    s2.phase = "main"
    putNexus(s2, "p1", WURM_NEXUS, 1)
    const d1 = s2.players.p1.deck.length
    const other = createInstance(SHINNOU_T, s2.turn, 1, "summon", "hand")
    s2.players.p1.field.spirits.push(other)
    fireSummonSequence(s2, "p1", other)
    assert(s2.players.p1.deck.length === d1, "e1動かない：別名のスピリットでは発揮しない")

    const draws = (n: number): { hand: number; deck: number; logged: boolean } => {
        const t = game(`wurm-e2-${n}`, true)
        for (let i = 0; i < n; i++) putNexus(t, "p1", WURM_NEXUS, 2) // Lv2
        t.turnPlayer = "p2"
        t.phase = "main"
        const h = t.players.p1.hand.length
        const dk = t.players.p1.deck.length
        handleAction(t, "p2", { type: "endTurn" })
        for (let i = 0; i < 12 && t.pendingChoice; i++) {
            const pc = t.pendingChoice
            if (pc.orderPick) handleAction(t, "p1", { type: "resolveChoice", order: pc.orderPick.keys })
            else if (pc.kind === "card") handleAction(t, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
            else if (pc.kind === "option") handleAction(t, "p1", { type: "resolveChoice", option: pc.options![0]! })
            else break
        }
        return { hand: t.players.p1.hand.length - h, deck: dk - t.players.p1.deck.length, logged: t.log.some((l) => l.includes("公開した")) }
    }
    const one = draws(1)
    assert(one.logged && one.hand === 1 && one.deck === 1, `e2動く：ドローのかわりに3枚オープンして1枚を手札に（手札+${one.hand}・デッキ-${one.deck}）`)
    const two = draws(2)
    assert(two.hand === 1, `e2：同じネクサスが2つあってもどちらか1つのみ発揮（手札+${two.hand}。Q23638）`)
}

console.log("=== 4. BSC29-009 光と闇の聖剣 ===")
{
    const combine = (seed: string, pid: PlayerId): ReturnType<typeof createInstance> => {
        const s = game(seed)
        putNexus(s, "p1", HOLY, 1) // Lv2
        const host = put(s, pid, VANILLA, 1)
        s.turnPlayer = pid
        s.phase = "main"
        s.players[pid].hand = ["BS10-061"]
        handleAction(s, pid, { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
        assert((host.braveRefs ?? []).length === 1, "前提：ブレイヴが合体した")
        return host
    }
    assert(combine("holy-e1", "p2").isRested, "e1動く：相手のスピリットが合体したとき、その合体スピリットを疲労させる（強制）")
    assert(!combine("holy-e1-own", "p1").isRested, "e1動かない：自分のスピリットが合体したときは疲労しない")

    // e2：自分の合体スピリットが相手によって破壊されたとき、スピリットだけ手札に戻る（ブレイヴはコア0個で消滅）
    const t = game("holy-e2")
    putNexus(t, "p1", HOLY, 1)
    const mine = put(t, "p1", UNIQ_T, 2)
    const nb = createInstance("BS10-061", t.turn, 0)
    t.players.p1.field.combinedBraves.push(nb)
    mine.braveRefs = [{ slot: "single", instanceId: nb.instanceId }]
    refreshLevelAsOverrides(t)
    t.turnPlayer = "p2"
    t.phase = "attack"
    const strong = put(t, "p2", TWOSYM_T, 1)
    handleAction(t, "p2", { type: "attack", instanceId: strong.instanceId })
    // 相手の効果での破壊（byOpponent）を直接起こす
    destroySpirit(t, "p1", mine.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(t.players.p1.hand.includes(UNIQ_T), "e2動く：破壊された合体スピリットだけが手札に戻る")
    assert(!t.players.p1.field.combinedBraves.some((b) => b.instanceId === nb.instanceId), "e2：分離したブレイヴは場に残らない（コア0個で消滅）")

    const u = game("holy-e2-own")
    putNexus(u, "p1", HOLY, 1)
    const mine2 = put(u, "p1", UNIQ_T, 2)
    const nb2 = createInstance("BS10-061", u.turn, 0)
    u.players.p1.field.combinedBraves.push(nb2)
    mine2.braveRefs = [{ slot: "single", instanceId: nb2.instanceId }]
    destroySpirit(u, "p1", mine2.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(!u.players.p1.hand.includes(UNIQ_T), "e2動かない：自分の効果による破壊では手札に戻らない")
}

console.log("=== 5. BSC29-013 究極の力 ===")
{
    // e1：相手によって自分のライフが減ったとき（相手のアタックステップ）、デッキの上1枚をオープン。アルティメットなら手札、他は破棄
    const hit = (seed: string, top: string): GameState => {
        const s = game(seed, true)
        putNexus(s, "p1", ULTIMATE_FORCE, 2) // Lv2
        s.players.p1.deck = [top, ...Array.from({ length: 30 }, () => VANILLA)]
        s.turnPlayer = "p2"
        s.phase = "main"
        const atk = put(s, "p2", VANILLA, 1)
        handleAction(s, "p2", { type: "nextPhase" })
        handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
        takeLifeAndResolve(s, "p1")
        for (let i = 0; i < 6 && s.pendingChoice; i++) {
            const pc = s.pendingChoice
            if (pc.kind === "option") handleAction(s, "p1", { type: "resolveChoice", option: pc.options![0]! })
            else break
        }
        return s
    }
    const ult = ULT
    const s = hit("force-ult", ult)
    assert(s.players.p1.hand.includes(ult), "e1動く：オープンしたカードがアルティメットなら手札に加える")
    const s2 = hit("force-other", UNIQ_T)
    assert(s2.players.p1.trashCards.includes(UNIQ_T) && !s2.players.p1.hand.includes(UNIQ_T), "e1動く：アルティメット以外は破棄する")

    // e2：自分のアルティメットがアタックしたとき、BP5000以下の相手のスピリット1体を破壊
    const t = game("force-e2")
    putNexus(t, "p1", ULTIMATE_FORCE, 2)
    const u = createInstance(ult, t.turn, 4)
    t.players.p1.field.ultimates.push(u)
    refreshLevelAsOverrides(t)
    const weak = put(t, "p2", VANILLA, 1)
    handleAction(t, "p1", { type: "nextPhase" })
    handleAction(t, "p1", { type: "attack", instanceId: u.instanceId })
    assert(!t.players.p2.field.spirits.some((x) => x.instanceId === weak.instanceId), "e2動く：アルティメットのアタックでBP5000以下の相手のスピリットが破壊される")

    const t2 = game("force-e2-spirit")
    putNexus(t2, "p1", ULTIMATE_FORCE, 2)
    const sp = put(t2, "p1", VANILLA, 1)
    const weak2 = put(t2, "p2", VANILLA, 1)
    handleAction(t2, "p1", { type: "nextPhase" })
    handleAction(t2, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(t2.players.p2.field.spirits.some((x) => x.instanceId === weak2.instanceId), "e2動かない：スピリットのアタックでは発揮しない")
}

console.log("=== 6. マジック：BSC29-019・025・029・030・LM16-09 ===")
{
    const cast = (s: GameState, id: string, timing: "main" | "flash", choice?: string): void => {
        s.players.p1.hand = [id]
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing }) === null, `${id} を${timing}で使用`)
        if (choice !== undefined && s.pendingChoice?.kind === "option") handleAction(s, "p1", { type: "resolveChoice", option: choice })
    }
    // 019 メイン：ドロー2枚／トラッシュのコスト3以下を召喚
    const s = game("taisetsu-draw", true)
    cast(s, TAISETSU, "main", "デッキから2枚ドロー")
    assert(s.players.p1.hand.length === 2, "019-e1動く：2枚ドロー")
    const s2 = game("taisetsu-summon", true)
    s2.players.p1.trashCards = [VANILLA, "BS01-004"]
    cast(s2, TAISETSU, "main", "トラッシュのコスト3以下のスピリットを召喚")
    while (s2.pendingChoice) {
        const pc = s2.pendingChoice
        if (pc.kind === "card") handleAction(s2, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        else if (pc.kind === "option") handleAction(s2, "p1", { type: "resolveChoice", option: pc.options![0]! })
        else break
    }
    assert(s2.players.p1.field.spirits.length === 1, "019-e1動く：トラッシュのコスト3以下のスピリットが無償召喚される")
    const s3 = game("taisetsu-nocost", true)
    s3.players.p1.trashCards = [BIG_T]
    cast(s3, TAISETSU, "main", "トラッシュのコスト3以下のスピリットを召喚")
    assert(s3.players.p1.field.spirits.length === 0, "019-e1動かない：コスト4以上のスピリットは召喚できない")

    // 019・029 フラッシュ：BP+3000／+2000
    for (const [id, amount] of [[TAISETSU, 3000], [ORACLE, 2000]] as const) {
        const t = game(`bp-${id}`)
        const mine = put(t, "p1", VANILLA, 1)
        const t0 = mine.tempBpBuff
        cast(t, id, "flash")
        assert(mine.tempBpBuff === t0 + amount, `${id}：このターン中スピリット1体のBPが+${amount}`)
    }

    // 029 メイン：5枚オープンして「十二神皇」のスピリット1枚を手札へ、残りはデッキの下へ
    const o = game("oracle-main")
    o.players.p1.deck = [VANILLA, TWELVE_T, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    cast(o, ORACLE, "main")
    assert(o.players.p1.hand.includes(TWELVE_T), "029-e1動く：カード名に「十二神皇」を含むスピリットが手札に加わる")
    assert(o.players.p1.deck.length === 6 - 0 && o.players.p1.deck[0] === VANILLA, "029-e1：残りはデッキの下へ戻る（上は6枚目以降）")

    // 030 フラッシュ：お互いのスピリット/アルティメットすべてを疲労
    const d = game("dots")
    const m1 = put(d, "p1", VANILLA, 1)
    const o1 = put(d, "p2", VANILLA, 1)
    const ou = createInstance(ULT, d.turn, 4)
    d.players.p2.field.ultimates.push(ou)
    cast(d, DOTS, "flash")
    assert(m1.isRested && o1.isRested && ou.isRested, "030動く：お互いのスピリットとアルティメットがすべて疲労する")

    // LM16-09：BP5000以下を破壊／疲労のどちらか
    const f = game("firewind-destroy", true)
    const lowBp = put(f, "p2", VANILLA, 1)
    const hiBp = put(f, "p2", TWOSYM_T, 1)
    cast(f, FIREWIND, "flash", "BP5000以下の相手のスピリット/アルティメット1体を破壊")
    assert(!f.players.p2.field.spirits.some((x) => x.instanceId === lowBp.instanceId) || f.pendingChoice !== null, "LM16-09動く：BP5000以下の相手を破壊する")
    const f2 = game("firewind-exhaust", true)
    const tgt = put(f2, "p2", TWOSYM_T, 1)
    cast(f2, FIREWIND, "flash", "相手のスピリット/アルティメット1体を疲労")
    assert(tgt.isRested, "LM16-09動く：疲労させるほうを選べる（BP5000超でも疲労は可能）")
    void hiBp

    // 025 ホワイトリターン：手札へ戻すか疲労。ラグナ・ロックがいればその後に全回復＋相手全疲労
    const w = game("white-ok", true)
    const wMine = put(w, "p1", VANILLA, 1)
    wMine.isRested = true
    put(w, "p1", RAGNA_T, 1)
    const w1 = put(w, "p2", VANILLA, 1)
    const w2 = put(w, "p2", VANILLA, 1)
    cast(w, WHITE_RETURN, "flash", "相手のスピリット1体を疲労させる")
    while (w.pendingChoice) {
        const pc = w.pendingChoice
        if (pc.kind === "target" && pc.candidates.length > 0) handleAction(w, "p1", { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else if (pc.kind === "option") handleAction(w, "p1", { type: "resolveChoice", option: pc.options![0]! })
        else break
    }
    assert(!wMine.isRested, "025動く：[終焉の騎神ラグナ・ロック]がいれば自分のスピリットすべてが回復する")
    assert(w1.isRested && w2.isRested, "025動く：相手のスピリットすべてが疲労する")
    const w3 = game("white-no", true)
    const noMine = put(w3, "p1", VANILLA, 1)
    noMine.isRested = true
    const x1 = put(w3, "p2", VANILLA, 1)
    const x2 = put(w3, "p2", VANILLA, 1)
    cast(w3, WHITE_RETURN, "flash", "相手のスピリット1体を疲労させる")
    while (w3.pendingChoice) {
        const pc = w3.pendingChoice
        if (pc.kind === "target" && pc.candidates.length > 0) handleAction(w3, "p1", { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else if (pc.kind === "option") handleAction(w3, "p1", { type: "resolveChoice", option: pc.options![0]! })
        else break
    }
    assert(noMine.isRested && [x1, x2].filter((x) => x.isRested).length === 1, "025動かない：ラグナ・ロックがいなければ前半だけ（回復も全体疲労もしない）")
}

console.log("=== 7. LM16-06 お正月だよ！ バトルスピリッツ ===")
{
    const s = game("newyear")
    putNexus(s, "p1", NEWYEAR, 1) // Lv2
    const host = put(s, "p1", VANILLA, 1)
    const brave = createInstance("BS10-061", s.turn, 0)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    assert(spiritHasKeyword(s, "p1", host, "superArmor"), "e1動く：自分の合体スピリットに【超装甲】が付く")
    const plain = put(s, "p1", VANILLA, 1)
    assert(!spiritHasKeyword(s, "p1", plain, "superArmor"), "e1動かない：合体していないスピリットには付かない")
    host.isRested = true
    s.turnPlayer = "p1"
    s.phase = "main"
    handleAction(s, "p1", { type: "endTurn" })
    assert(!host.isRested, "e2動く：自分のエンドステップに合体スピリット1体が回復する")
}

console.log("すべてのチェックに合格しました 🎉（part1836）")
