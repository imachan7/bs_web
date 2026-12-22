// smoke パート1777（効果文とデータの食い違い修正：BS14-081・GX23・LM13-01・BS35-028・BS35-029・BS37-029・BS22-X04）
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"

const CITY = "BS14-081" // 神樹の切り株都市（緑ネクサス）
const GREEN_SP = "BS01-054" // ショックイーター（緑スピリット・コスト2）
const GX23 = "GX23" // 運命神焔武（赤マジック・薬師寺アラタ専用バースト）
const DARK = "LM13-01" // 光と闇の聖剣シャイニング・オブ・ダーク（赤ブレイヴ）
const HOST5 = "SD03-005" // ビッグ・ホーン（赤スピリット・コスト5・Lv2 2コア BP6000）
const VAN = "BS01-002" // ロクケラトプス（赤スピリット・コスト1・Lv1 BP1000）
const BIG = "BS01-003" // テラノセイバー（赤スピリット・Lv2 3コア BP6000）
const MANTIS = "BS35-028" // はぐれ忍者マンティスロウ（緑スピリット・系統：忍風・Lv1 BP3000）
const FALCON = "BS35-029" // 乙騎士エウロス・ファルコン（緑スピリット・Lv1 BP4000）
const HOPPER = "BS37-029" // ハイカラ忍者バーバリホッパー（緑スピリット・系統：忍風・Lv2 3コア BP7000）
const GRIFFON = "BS22-X04" // 黒皇機獣ダークネス・グリフォン（白スピリット・コスト8）

console.log("=== 前提: カードの機械確認 ===")
{
    const expected: [string, string][] = [
        [CITY, "神樹の切り株都市"],
        [GREEN_SP, "ショックイーター"],
        [GX23, "運命神焔武"],
        [DARK, "光と闇の聖剣シャイニング・オブ・ダーク"],
        [HOST5, "ビッグ・ホーン"],
        [VAN, "ロクケラトプス"],
        [BIG, "テラノセイバー"],
        [MANTIS, "はぐれ忍者マンティスロウ"],
        [FALCON, "乙騎士エウロス・ファルコン"],
        [HOPPER, "ハイカラ忍者バーバリホッパー"],
        [GRIFFON, "黒皇機獣ダークネス・グリフォン"],
    ]
    for (const [id, name] of expected) assert(getCard(id).name === name, `${id} は ${name}`)
}

function setup(
    seed: string,
    opts?: {
        p1Name?: string
        turnPlayer?: PlayerId
        phase?: GameState["phase"]
        p1Spirits?: { card: string; cores: number; rested?: boolean }[]
        p2Spirits?: { card: string; cores: number; rested?: boolean }[]
        p1Nexuses?: string[]
        p1Hand?: string[]
        p1DeckTop?: string[]
    },
): GameState {
    const s = createGame(seed, { p1: opts?.p1Name ?? "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.turn = 3
    s.turnPlayer = opts?.turnPlayer ?? "p1"
    s.priorityPlayer = s.turnPlayer
    s.phase = opts?.phase ?? "attack"
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.trashCores = 0
        p.hand = []
        p.deck = Array.from({ length: 30 }, () => VAN)
        p.trashCards = []
        p.field.spirits = []
        p.field.nexuses = []
        p.field.ultimates = []
        p.field.combinedBraves = []
        p.burst = null
        p.burstSet = false
        p.soulCore = null
    }
    for (const x of opts?.p1Spirits ?? []) {
        const inst = createInstance(x.card, s.turn - 1, x.cores)
        if (x.rested) inst.isRested = true
        s.players.p1.field.spirits.push(inst)
    }
    for (const x of opts?.p2Spirits ?? []) {
        const inst = createInstance(x.card, s.turn - 1, x.cores)
        if (x.rested) inst.isRested = true
        s.players.p2.field.spirits.push(inst)
    }
    for (const id of opts?.p1Nexuses ?? []) {
        s.players.p1.field.nexuses.push(createInstance(id, s.turn - 1, 0))
    }
    if (opts?.p1Hand) s.players.p1.hand = [...opts.p1Hand]
    if (opts?.p1DeckTop) s.players.p1.deck.unshift(...opts.p1DeckTop)
    refreshLevelAsOverrides(s)
    return s
}

function answerYes(s: GameState, label: string): void {
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "option", `${label}：確認(option)が出る（実際: ${pc?.kind ?? "none"}）`)
    if (pc && pc.kind === "option") {
        const opt = pc.options?.[0]
        assert(opt !== undefined, `${label}：選択肢がある`)
        if (opt !== undefined) {
            const err = act(s, pc.pid, { type: "resolveChoice", option: opt })
            assert(err === null, `${label}：「はい」が通る（${err ?? ""}）`)
        }
    }
}

function answerNo(s: GameState, label: string): void {
    const pc = s.pendingChoice
    assert(pc !== null, `${label}：選択が出る`)
    if (pc) {
        const err = act(s, pc.pid, { type: "resolveChoice" })
        assert(err === null, `${label}：断る/やめるが通る（${err ?? ""}）`)
    }
}

function combine(s: GameState, host: CardInstance, braveId: string): void {
    const brave = createInstance(braveId, s.turn, 0)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
}

console.log("=== 1. BS14-081-e1: エンドステップのデッキ1枚オープンは任意 ===")
{
    // 1a. 断る → 召喚されずデッキ上そのまま、リザーブ減らない
    const s1 = setup("bs14-081-no", { phase: "attack", p1Nexuses: [CITY], p1DeckTop: [GREEN_SP] })
    assert(act(s1, "p1", { type: "endTurn" }) === null, "エンドステップへ進める")
    answerNo(s1, "BS14-081 オープン確認を断る")
    assert(!s1.players.p1.field.spirits.some((x) => x.cardId === GREEN_SP), "断ると召喚されない")
    assert(s1.players.p1.deck[0] === GREEN_SP, "断るとデッキの上はそのまま")
    assert(s1.players.p1.trashCores === 0, "断るとコストも払われない")

    // 1b. 受ける → オープンして緑スピリットをコスト支払い召喚できる
    const s2 = setup("bs14-081-yes", { phase: "attack", p1Nexuses: [CITY], p1DeckTop: [GREEN_SP] })
    assert(act(s2, "p1", { type: "endTurn" }) === null, "エンドステップへ進める（受ける側）")
    answerYes(s2, "BS14-081 オープン確認を受ける")
    for (let i = 0; i < 6 && s2.pendingChoice; i++) {
        const pc = s2.pendingChoice
        if (pc.kind === "option") answerYes(s2, `BS14-081 続き確認#${i}`)
        else if (pc.kind === "card") assert(act(s2, pc.pid, { type: "resolveChoice", cardIndex: 0 }) === null, "オープンしたカードを選ぶ")
        else break
    }
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === GREEN_SP), "受ければ緑スピリットが召喚される")
    assert(s2.players.p1.trashCores > 0, "コストを支払っている")
}

console.log("=== 2. GX23-e1: バースト発動後のデッキ5枚オープンは任意 ===")
{
    function triggerGx23(seed: string) {
        const s = setup(seed, {
            p1Name: "薬師寺アラタ",
            turnPlayer: "p2",
            phase: "attack",
            p2Spirits: [{ card: VAN, cores: 1 }],
            p1DeckTop: [GREEN_SP, VAN, VAN, VAN, VAN],
        })
        s.players.p1.burst = GX23
        s.players.p1.burstSet = true
        const atk = s.players.p2.field.spirits[0]!
        assert(act(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手がアタック")
        // フラッシュ両者パス → ライフで受ける → バースト確認
        for (let i = 0; i < 6 && !s.pendingChoice && s.battle; i++) {
            const err = act(s, s.priorityPlayer, { type: "pass" })
            if (err !== null) act(s, "p1", { type: "takeLife" })
        }
        answerYes(s, "GX23 バースト発動確認を受ける")
        return s
    }

    // 2a. オープン確認を断る → デッキは減らず、手札も増えず、スピリットも出ない
    const s1 = triggerGx23("gx23-no")
    const deckBefore = s1.players.p1.deck.length
    answerNo(s1, "GX23 デッキ5枚オープン確認を断る")
    if (s1.pendingChoice) answerNo(s1, "GX23 thenPay 確認を断る")
    assert(s1.players.p1.deck.length === deckBefore, `断るとデッキが減らない（${s1.players.p1.deck.length} === ${deckBefore}）`)
    assert(s1.players.p1.hand.length === 0, "断ると手札が増えない")
    assert(s1.players.p1.field.spirits.length === 0, "断るとスピリットは召喚されない")

    // 2b. オープン確認を受ける → 5枚オープンし、1体召喚＋残り4枚手札
    const s2 = triggerGx23("gx23-yes")
    const deckBefore2 = s2.players.p1.deck.length
    answerYes(s2, "GX23 デッキ5枚オープン確認を受ける")
    for (let i = 0; i < 8 && s2.pendingChoice; i++) {
        const pc = s2.pendingChoice
        if (pc.kind === "card") assert(act(s2, pc.pid, { type: "resolveChoice", cardIndex: 0 }) === null, "GX23 召喚するスピリットを選ぶ")
        else if (pc.kind === "option" && pc.burstThenPay) answerNo(s2, "GX23 thenPay は断る")
        else if (pc.kind === "option") answerYes(s2, `GX23 召喚の選択#${i}`)
        else break
    }
    assert(s2.players.p1.deck.length === deckBefore2 - 5, "受ければデッキが5枚減る")
    assert(s2.players.p1.field.spirits.length === 1, "1体召喚される")
    assert(s2.players.p1.hand.length === 4, "残り4枚が手札に加わる")
}

console.log("=== 3. LM13-01-e2: 指定は強制、指定スピリットへのアタックは任意 ===")
{
    // 3a. 指定後にアタック確認を断る → 通常アタック（directed=false）になりライフが減る（合体ダブルシンボルで2点）
    const s1 = setup("lm13-no", { phase: "attack", p1Spirits: [{ card: HOST5, cores: 2 }], p2Spirits: [{ card: BIG, cores: 3 }] })
    const host = s1.players.p1.field.spirits[0]!
    const big = s1.players.p2.field.spirits[0]!
    combine(s1, host, DARK)
    assert(act(s1, "p1", { type: "attack", instanceId: host.instanceId }) === null, "LM13-01 合体でアタック")
    assert(s1.pendingChoice?.kind === "target", "まず相手のスピリット指定(target)が出る")
    assert(act(s1, "p1", { type: "resolveChoice", instanceId: big.instanceId }) === null, "相手のスピリットを指定")
    answerNo(s1, "LM13-01 指定アタック確認を断る")
    assert(s1.battle !== null && !s1.battle.directed, "断ると指定アタックにならない（directed === false）")
    for (let i = 0; i < 6 && s1.battle; i++) {
        const err = act(s1, s1.priorityPlayer, { type: "pass" })
        if (err !== null) act(s1, "p2", { type: "takeLife" })
    }
    assert(s1.players.p2.life === 3, `通常アタックになりライフが減った（${s1.players.p2.life}）`)
    assert(s1.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "指定されたスピリットは破壊されていない")
}

console.log("=== 4. BS35-028-e1: 忍風を無償召喚したとき回復状態で残る（そうしたとき） ===")
{
    function destroyMantisByBattle(seed: string, hand: string[]) {
        const s = setup(seed, {
            phase: "attack",
            p1Spirits: [{ card: MANTIS, cores: 1 }],
            p2Spirits: [{ card: BIG, cores: 3 }],
            p1Hand: hand,
        })
        const mantis = s.players.p1.field.spirits[0]!
        const big = s.players.p2.field.spirits[0]!
        assert(act(s, "p1", { type: "attack", instanceId: mantis.instanceId }) === null, "マンティスロウでアタック")
        for (let i = 0; i < 10 && !s.pendingChoice && s.battle; i++) {
            const err = act(s, s.priorityPlayer, { type: "pass" })
            if (err !== null) assert(act(s, "p2", { type: "block", instanceId: big.instanceId }) === null, "相手がブロック")
        }
        return { s, mantis }
    }

    // 4a. 手札の忍風を無償召喚 → マンティスロウが回復状態でフィールドに残る
    const { s: s1, mantis: m1 } = destroyMantisByBattle("bs35-028-yes", [HOPPER])
    assert(s1.pendingChoice !== null, "忍風召喚の確認または選択が出る")
    for (let i = 0; i < 4 && s1.pendingChoice; i++) {
        const pc = s1.pendingChoice
        if (pc.kind === "option") answerYes(s1, `BS35-028 確認#${i}`)
        else if (pc.kind === "card") assert(act(s1, pc.pid, { type: "resolveChoice", cardIndex: 0 }) === null, "手札の忍風を選ぶ")
        else break
    }
    const remained = s1.players.p1.field.spirits.find((x) => x.instanceId === m1.instanceId)
    assert(remained !== undefined && !remained.isRested, "召喚したとき、回復状態でフィールドに残る")
    assert(s1.players.p1.field.spirits.some((x) => x.cardId === HOPPER), "忍風スピリットが無償召喚されている")
    assert(s1.players.p1.trashCores === 0, "無償召喚なのでコストは支払っていない")

    // 4b. 手札に忍風があるが召喚を断る → 残らずトラッシュへ
    const { s: s2, mantis: m2 } = destroyMantisByBattle("bs35-028-no", [HOPPER])
    answerNo(s2, "BS35-028 忍風召喚を断る")
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === m2.instanceId), "断るとフィールドに残らない")
    assert(s2.players.p1.hand.includes(HOPPER), "断ると忍風は手札に残る")

    // 4c. 手札に忍風が無い → 発動を選んでも召喚できず、残らない
    const { s: s3, mantis: m3 } = destroyMantisByBattle("bs35-028-empty", [VAN])
    if (s3.pendingChoice) answerYes(s3, "BS35-028 手札に忍風なしで確認を受ける")
    assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === m3.instanceId), "忍風が無ければ召喚できず残らない")
}

console.log("=== 5. BS35-029-e1: 相手スピリット不在でもボイドからコア1個置ける（そうしたとき） ===")
{
    // 5a. 相手スピリット0体でもアタック時にコア1個置ける
    const s1 = setup("bs35-029-no-opp", { phase: "attack", p1Spirits: [{ card: FALCON, cores: 1 }], p2Spirits: [] })
    const f1 = s1.players.p1.field.spirits[0]!
    assert(act(s1, "p1", { type: "attack", instanceId: f1.instanceId }) === null, "ファルコンでアタック（相手0体）")
    answerYes(s1, "BS35-029 コア増加確認を受ける（相手0体）")
    assert(f1.cores === 2, `相手スピリットがいなくてもボイドからコア1個置ける（cores=${f1.cores}）`)

    // 5b. 相手スピリットがいればコア1個置いて相手を疲労させる
    const s2 = setup("bs35-029-with-opp", { phase: "attack", p1Spirits: [{ card: FALCON, cores: 1 }], p2Spirits: [{ card: VAN, cores: 1 }] })
    const f2 = s2.players.p1.field.spirits[0]!
    const opp = s2.players.p2.field.spirits[0]!
    assert(act(s2, "p1", { type: "attack", instanceId: f2.instanceId }) === null, "ファルコンでアタック（相手あり）")
    answerYes(s2, "BS35-029 コア増加確認を受ける（相手あり）")
    if (s2.pendingChoice?.kind === "target") {
        assert(act(s2, "p1", { type: "resolveChoice", instanceId: opp.instanceId }) === null, "疲労させる相手スピリットを選ぶ")
    }
    assert(f2.cores === 2, "コアが1個増えている")
    assert(opp.isRested, "相手のスピリット1体が疲労している")

    // 5c. 断ればコアも増えず相手も疲労しない
    const s3 = setup("bs35-029-decline", { phase: "attack", p1Spirits: [{ card: FALCON, cores: 1 }], p2Spirits: [{ card: VAN, cores: 1 }] })
    const f3 = s3.players.p1.field.spirits[0]!
    const opp3 = s3.players.p2.field.spirits[0]!
    assert(act(s3, "p1", { type: "attack", instanceId: f3.instanceId }) === null, "ファルコンでアタック（断る）")
    answerNo(s3, "BS35-029 コア増加確認を断る")
    assert(f3.cores === 1 && !opp3.isRested, "断ればコアも増えず相手も疲労しない")
}

console.log("=== 6. BS37-029-e2 / e3: 他スピリット不在でも手札に戻れる（アタック時・ブロック時） ===")
{
    // 6a. アタック時：自分の他スピリット0体でも手札に戻れる
    const s1 = setup("bs37-029-atk-solo", { phase: "attack", p1Spirits: [{ card: HOPPER, cores: 3 }] })
    const h1 = s1.players.p1.field.spirits[0]!
    assert(act(s1, "p1", { type: "attack", instanceId: h1.instanceId }) === null, "バーバリホッパー(Lv2)でアタック")
    answerYes(s1, "BS37-029 アタック時バウンス確認を受ける（単独）")
    assert(s1.players.p1.hand.includes(HOPPER), "他スピリットがいなくても手札に戻れる")
    assert(s1.players.p1.field.spirits.length === 0, "フィールドから離れている")

    // 6b. アタック時：自分の疲労スピリットがいれば回復する
    const s2 = setup("bs37-029-atk-refresh", {
        phase: "attack",
        p1Spirits: [{ card: HOPPER, cores: 3 }, { card: VAN, cores: 1, rested: true }],
    })
    const h2 = s2.players.p1.field.spirits[0]!
    const ally2 = s2.players.p1.field.spirits[1]!
    assert(act(s2, "p1", { type: "attack", instanceId: h2.instanceId }) === null, "バーバリホッパー(Lv2)でアタック（味方あり）")
    answerYes(s2, "BS37-029 アタック時バウンス確認を受ける（味方あり）")
    if (s2.pendingChoice?.kind === "target") {
        assert(act(s2, "p1", { type: "resolveChoice", instanceId: ally2.instanceId }) === null, "回復させる味方を選ぶ")
    }
    assert(s2.players.p1.hand.includes(HOPPER) && !ally2.isRested, "手札に戻り、味方の疲労スピリットが回復する")

    // 6c. ブロック時（e3）：自分の他スピリット0体でも手札に戻れる
    const s3 = setup("bs37-029-blk-solo", {
        turnPlayer: "p2",
        phase: "attack",
        p1Spirits: [{ card: HOPPER, cores: 3 }],
        p2Spirits: [{ card: VAN, cores: 1 }],
    })
    const h3 = s3.players.p1.field.spirits[0]!
    const opp3 = s3.players.p2.field.spirits[0]!
    assert(act(s3, "p2", { type: "attack", instanceId: opp3.instanceId }) === null, "相手がアタック（ブロック時検証）")
    for (let i = 0; i < 4 && !s3.pendingChoice; i++) {
        const err = act(s3, s3.priorityPlayer, { type: "pass" })
        if (err !== null) assert(act(s3, "p1", { type: "block", instanceId: h3.instanceId }) === null, "バーバリホッパー(Lv2)でブロック")
    }
    answerYes(s3, "BS37-029 ブロック時バウンス確認を受ける（単独）")
    assert(s3.players.p1.hand.includes(HOPPER), "ブロック時も他スピリット不在で手札に戻れる")

    // 6d. ブロック時（e3）：自分の疲労スピリットがいれば回復する
    const s4 = setup("bs37-029-blk-refresh", {
        turnPlayer: "p2",
        phase: "attack",
        p1Spirits: [{ card: HOPPER, cores: 3 }, { card: VAN, cores: 1, rested: true }],
        p2Spirits: [{ card: VAN, cores: 1 }],
    })
    const h4 = s4.players.p1.field.spirits[0]!
    const ally4 = s4.players.p1.field.spirits[1]!
    const opp4 = s4.players.p2.field.spirits[0]!
    assert(act(s4, "p2", { type: "attack", instanceId: opp4.instanceId }) === null, "相手がアタック（ブロック時回復検証）")
    for (let i = 0; i < 4 && !s4.pendingChoice; i++) {
        const err = act(s4, s4.priorityPlayer, { type: "pass" })
        if (err !== null) assert(act(s4, "p1", { type: "block", instanceId: h4.instanceId }) === null, "バーバリホッパー(Lv2)でブロック（味方あり）")
    }
    answerYes(s4, "BS37-029 ブロック時バウンス確認を受ける（味方あり）")
    if (s4.pendingChoice?.kind === "target") {
        assert(act(s4, "p1", { type: "resolveChoice", instanceId: ally4.instanceId }) === null, "ブロック時に回復させる味方を選ぶ")
    }
    assert(s4.players.p1.hand.includes(HOPPER) && !ally4.isRested, "ブロック時に手札に戻り、味方が回復する")
}

console.log("=== 7. BS22-X04-e1: 相手のスピリット2体までを手札に戻す（0体・1体でやめられる） ===")
{
    function summonGriffon(seed: string) {
        const s = setup(seed, {
            phase: "main",
            p1Hand: [GRIFFON],
            p2Spirits: [{ card: VAN, cores: 1 }, { card: BIG, cores: 3 }],
        })
        assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ダークネス・グリフォンを召喚")
        return s
    }

    // 7a. 1体目からやめる（0体バウンス）
    const s0 = summonGriffon("bs22-x04-0")
    assert(s0.pendingChoice?.kind === "target" && s0.pendingChoice.optional === true, "1体目から任意(optional:true)のバウンス選択が出る")
    answerNo(s0, "BS22-X04 0体でやめる")
    assert(s0.players.p2.field.spirits.length === 2, "0体でやめれば相手2体とも場に残る")
    assert(s0.players.p2.hand.length === 0, "相手の手札は増えない")

    // 7b. 1体だけ戻して2体目をやめる（1体バウンス）
    const s1 = summonGriffon("bs22-x04-1")
    const first = s1.players.p2.field.spirits[0]!
    assert(act(s1, "p1", { type: "resolveChoice", instanceId: first.instanceId }) === null, "1体目を選ぶ")
    assert(s1.pendingChoice?.kind === "target" && s1.pendingChoice.optional === true, "2体目も任意(optional:true)の選択が出る")
    answerNo(s1, "BS22-X04 1体でやめる")
    assert(s1.players.p2.field.spirits.length === 1, "1体でやめれば相手は1体場に残る")
    assert(s1.players.p2.hand.length === 1, "1体だけ手札に戻っている")

    // 7c. 2体とも戻す
    const s2 = summonGriffon("bs22-x04-2")
    const [a, b] = s2.players.p2.field.spirits
    assert(act(s2, "p1", { type: "resolveChoice", instanceId: a!.instanceId }) === null, "2体バウンスの1体目")
    assert(act(s2, "p1", { type: "resolveChoice", instanceId: b!.instanceId }) === null, "2体バウンスの2体目")
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.hand.length === 2, "2体とも手札に戻る")
}

console.log("すべてのチェックに合格しました 🎉（part1777）")
