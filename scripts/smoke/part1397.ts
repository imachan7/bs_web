// smoke パート1397（BS32 u08：N6 機巧犬キシュードッグ 1度に2枚以上ドロー時の全戻し。Q5408〜Q5413・Q29479・Q29480・Q31800）
import {
    act,
    assert,
    createGame,
    createInstance,
    draw,
    fireBurstOnEvent,
    getCard,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"

const KISHU = "BS32-029" // 機巧犬キシュードッグ（白・コスト2）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS = "BS01-106" // 隠されたる賢者の樹（緑・ネクサス）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const WHITE_ARMOR = "BS12-028" // セイルフィッシュ（白・Lv1【重装甲：白】）
const HAND_IMMUNE_NEXUS = "BS14-082" // 五角形の砦（白・Lv1手札が相手の効果を受けない）
const STRONG_DRAW = "SD02-017" // ストロングドロー（赤マジック。3枚ドローした後、手札2枚を破棄）
const KCMD = "SD24-013" // キングスコマンド（青マジック。バースト：3枚ドロー、1枚破棄）
const MESSIAH = "BS22-009" // 剣星メサイア・ドラゴン（合体しているブレイヴの合体アタック時をもう1度発揮できる）
const HOTJUP = "BS20-056" // ホットジュピター・ドラゴン（ブレイヴ。合体アタック時：1枚ドロー）
const RURI = "BS31-053" // 戦国姫 瑠璃（系統：戦姫）
const ON_DESTROY_DRAW = "TEST-BS32-U08-INTERRUPT" // 破壊時に別効果で1枚引く割り込み用スピリット

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KISHU).name === "機巧犬キシュードッグ" && getCard(KISHU).type === "spirit", "029は機巧犬キシュードッグ")
    assert(getCard("BS32-036").name === "機巧要塞ハクゲイン" && getCard("BS32-036").effects.some((e) => e.kind === "burst" && e.sBurst === true), "036はSバースト持ちハクゲイン")
    assert(getCard("BS32-037").name === "けうけげん" && getCard("BS32-037").effects.length === 0, "037はバニラ")
    assert(getCard("BS32-038").name === "戦国姫 瑞樹" && getCard("BS32-038").type === "spirit", "038は戦国姫 瑞樹")
    assert(getCard("BS32-059").name === "亀甲獣カブトガメ" && getCard("BS32-059").type === "brave", "059は亀甲獣カブトガメ")
    assert(getCard("BS32-078").name === "リミテッドバリア" && getCard("BS32-078").type === "magic", "078はリミテッドバリア")
    assert(getCard("BS32-079").name === "フォースクローク" && getCard("BS32-079").effects.some((e) => e.kind === "burst" && e.sBurst === true), "079はSバースト持ちフォースクローク")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(NEXUS).name === "隠されたる賢者の樹" && getCard(NEXUS).type === "nexus", "NEXUS確認")
    assert(getCard(ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE).type === "ultimate", "ULTIMATE確認")
    assert(getCard(WHITE_ARMOR).name === "セイルフィッシュ" && getCard(WHITE_ARMOR).type === "spirit", "WHITE_ARMOR確認")
    assert(getCard(HAND_IMMUNE_NEXUS).name === "五角形の砦" && getCard(HAND_IMMUNE_NEXUS).type === "nexus", "HAND_IMMUNE_NEXUS確認")

    const base = getCard(VANILLA)
    CARD_DB.set(ON_DESTROY_DRAW, {
        ...base,
        cardId: ON_DESTROY_DRAW,
        name: "割り込み確認用スピリット",
        effects: [
            {
                id: `${ON_DESTROY_DRAW}-e1`,
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1, 2, 3],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    })
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 1枚+1枚の割り込みなしで発揮し、スピリット/アルティメット/ネクサス/手札すべてがデッキの下へ戻る（Q5413） ===")
{
    const s = game("case1")
    put(s, "p1", KISHU, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", ULTIMATE, 1)
    put(s, "p2", NEXUS, 0)
    s.players.p2.hand = [VANILLA, NEXUS]
    const deckBefore = s.players.p2.deck.length

    resolveAction(s, "p2", null, { type: "sequence", actions: [{ type: "draw", count: 1 }, { type: "draw", count: 1 }] })

    assert(s.players.p2.field.spirits.length === 0, "p2のスピリットがデッキの下に戻る")
    assert(s.players.p2.field.ultimates.length === 0, "p2のアルティメットがデッキの下に戻る")
    assert(s.players.p2.field.nexuses.length === 0, "p2のネクサスがデッキの下に戻る")
    assert(s.players.p2.hand.length === 0, "p2の手札がすべてデッキの下に戻る")
    // 2枚引いて、手札4枚+場3枚=7枚が戻る → deckBefore - 2 + 7 = deckBefore + 5
    assert(s.players.p2.deck.length === deckBefore + 5, `デッキ枚数が一致（実際=${s.players.p2.deck.length}）`)
    assert(s.effectDrawStreak === undefined, "効果終了後に集計記録が消える")
}

console.log("=== 2. 1枚ドローと1枚ドローの間に別の効果が割り込んだら発揮しない（Q5413） ===")
{
    const s = game("case2")
    put(s, "p1", KISHU, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p1", ON_DESTROY_DRAW, 1)
    s.players.p2.hand = [VANILLA]

    // 1枚ドロー → 相手の破壊時効果持ちを破壊＋settleDerivedで破壊時効果を割り込み解決 → 1枚ドロー
    resolveAction(s, "p2", null, {
        type: "sequence",
        actions: [
            { type: "draw", count: 1 },
            { type: "destroy", count: 1, filter: { maxBp: 5000 } },
            { type: "settleDerived" },
            { type: "draw", count: 1 },
        ],
    })

    assert(s.players.p2.field.spirits.length === 1, "割り込みがあったのでp2のスピリットは戻らない")
    assert(s.players.p2.hand.length === 3, "p2の手札は元1+2ドロー=3枚のまま")
    assert(s.effectDrawStreak === undefined, "効果終了後に集計記録が消える")
}

console.log("=== 3. ドローステップの2枚・デッキ1枚しかなく実ドロー1枚では発揮しない（Q29479） ===")
{
    const s1 = game("case3a")
    put(s1, "p1", KISHU, 1)
    put(s1, "p2", VANILLA, 1)
    draw(s1, "p2", 2, true)
    assert(s1.players.p2.field.spirits.length === 1 && s1.players.p2.hand.length === 2, "ドローステップの2枚ドローでは発揮しない")
    assert(s1.effectDrawStreak === undefined, "ドローステップでは集計記録が残らない")

    const s2 = game("case3b")
    put(s2, "p1", KISHU, 1)
    put(s2, "p2", VANILLA, 1)
    s2.players.p2.deck = [VANILLA]
    resolveAction(s2, "p2", null, { type: "draw", count: 2 })
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.hand.length === 1, "実際に引けたのが1枚だけなら発揮しない")
    assert(s2.effectDrawStreak === undefined, "集計記録が消える")
}

console.log("=== 4. 耐性（重装甲：白・手札耐性）・相手の効果で引かされた場合・両者2枚ドロー時の1回発揮（Q5412） ===")
{
    // 4a. 重装甲：白と手札耐性（五角形の砦）
    const s = game("case4a")
    put(s, "p1", KISHU, 1)
    const armored = put(s, "p2", WHITE_ARMOR, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", HAND_IMMUNE_NEXUS, 0)
    s.players.p2.hand = [VANILLA]

    resolveAction(s, "p2", null, { type: "draw", count: 2 })

    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]?.instanceId === armored.instanceId, "重装甲：白のスピリットだけ残る")
    assert(s.players.p2.field.nexuses.length === 0, "五角形の砦自身は耐性が無いのでデッキの下へ戻る")
    assert(s.players.p2.hand.length === 3, "手札が先に判定される時点で五角形の砦があるため手札3枚は戻らない")

    // 4b. p2 の効果で p1 に2枚ドローさせた場合 → 戻されるのは効果の持ち主 p2 側
    const s2 = game("case4b")
    put(s2, "p1", KISHU, 1)
    put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [VANILLA]
    s2.players.p2.hand = [VANILLA]
    resolveAction(s2, "p2", null, { type: "draw", count: 2, side: "opponent" })
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.hand.length === 0, "効果の持ち主p2の場と手札が戻る")
    assert(s2.players.p1.field.spirits.length === 1 && s2.players.p1.hand.length === 3, "引かされたp1側は戻らない")

    // 4c. 同じ効果で p1 と p2 の両方が2枚引いても発揮は1回、かつキシュードッグ不在でも記録は消える
    const s3 = game("case4c")
    put(s3, "p1", KISHU, 1)
    put(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", null, { type: "sequence", actions: [{ type: "draw", count: 2 }, { type: "draw", count: 2, side: "opponent" }] })
    assert(s3.players.p2.field.spirits.length === 0 && s3.players.p2.hand.length === 0, "両者2枚ドローでp2側が戻る")
    const returnedLogs = s3.log.filter((l) => l.includes("手札") && l.includes("デッキの下に戻した"))
    assert(returnedLogs.length === 1, `キシュードッグ1体につき発揮は1回（実際=${returnedLogs.length}）`)

    const s4 = game("case4d")
    resolveAction(s4, "p2", null, { type: "draw", count: 2 })
    assert(s4.effectDrawStreak === undefined, "キシュードッグ不在でも集計記録が残らない")
}

console.log("=== 5. 戻される側（p2）が手札→フィールドの順に順番を選ぶ（interactiveTargets=true。Q5410・Q29480） ===")
{
    const s = game("case5", true)
    put(s, "p1", KISHU, 1)
    const sp = put(s, "p2", VANILLA, 1)
    const nx = put(s, "p2", NEXUS, 0)
    // 山札の上が ULTIMATE, WHITE_ARMOR の順になるように固定
    s.players.p2.deck = [ULTIMATE, WHITE_ARMOR, VANILLA]
    s.players.p2.hand = []

    resolveAction(s, "p2", null, { type: "draw", count: 2 })
    // 手札は [ULTIMATE, WHITE_ARMOR]。まず手札の順番選択が戻される側 p2 に出る
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2" && s.pendingChoice.kind === "card", "手札の順番選択が戻される側p2に出る")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.nexuses.length === 1, "手札を戻す選択中はまだフィールドが場にある")
    // index 1（WHITE_ARMOR）を先に選ぶ → 残り index 0（ULTIMATE）が自動で続き、手札は WHITE_ARMOR, ULTIMATE の順でデッキの下へ
    assert(act(s, "p2", { type: "resolveChoice", cardIndex: 1 }) === null, "手札の1枚目を選ぶ")
    assert(s.players.p2.hand.length === 0, "手札が先にデッキの下へ戻った")

    // 次にフィールド（sp と nx）の順番選択が戻される側 p2 に出る
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2" && s.pendingChoice.kind === "target", "フィールドの順番選択が戻される側p2に出る")
    assert(s.pendingChoice?.candidates.includes(sp.instanceId) === true && s.pendingChoice?.candidates.includes(nx.instanceId) === true, "スピリットとネクサス両方が候補にある")
    // nx を先に選ぶ → 残り sp が自動で続く
    assert(act(s, "p2", { type: "resolveChoice", instanceId: nx.instanceId }) === null, "フィールドの1枚目にネクサスを選ぶ")
    assert(s.pendingChoice === null, "すべての選択が完了")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.nexuses.length === 0, "フィールドがすべてデッキの下へ戻った")
    // デッキの中身：[元VANILLA, 手札WHITE_ARMOR, 手札ULTIMATE, 場NEXUS, 場VANILLA]
    assert(
        s.players.p2.deck.join(",") === [VANILLA, WHITE_ARMOR, ULTIMATE, NEXUS, VANILLA].join(","),
        `選んだ順（手札→フィールド）でデッキの下に並んでいる（実際=${s.players.p2.deck.join(",")}）`,
    )
    assert(!s.log.some((l) => l.includes("アルティメット・ドラグサウルス") && l.includes("手札")), "手札を戻すログにカード名が出ていない（非公開）")
}

console.log("=== 6. 待機中のキシュードッグは発揮しない（Q31800） ===")
{
    const s = game("case6")
    put(s, "p1", KISHU, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [VANILLA]

    // 1つの効果の中でキシュードッグを破壊待機にしながら2枚ドロー
    resolveAction(s, "p2", null, {
        type: "sequence",
        actions: [
            { type: "destroy", count: 1, filter: { maxBp: 5000 } },
            { type: "draw", count: 2 },
        ],
    })

    assert(s.players.p1.field.spirits.length === 0, "キシュードッグは破壊された")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.hand.length === 3, "待機中だったキシュードッグは2つ目の効果を発揮しない")
}

console.log("=== 7. 既存のバウンス（スピリット1体をデッキの下に戻す）が変わらない ===")
{
    const s = game("case7")
    const target = put(s, "p2", VANILLA, 1)
    const deckBefore = s.players.p2.deck.length
    resolveAction(s, "p1", null, { type: "return", to: "deckBottom", count: 1 })
    assert(s.players.p2.field.spirits.length === 0, "対象のスピリットがデッキの下へ戻る")
    assert(s.players.p2.deck.length === deckBefore + 1 && s.players.p2.deck[s.players.p2.deck.length - 1] === target.cardId, "デッキの一番下に入っている")
}

console.log("=== 8. マジックの3枚ドロー：途中に選択が挟まっても、効果を全部解決してから発揮する（Q29479） ===")
for (const interactive of [false, true]) {
    const s = game(`case8-${interactive}`, interactive)
    assert(getCard(STRONG_DRAW).name === "ストロングドロー", "STRONG_DRAW確認")
    put(s, "p1", KISHU, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [STRONG_DRAW]
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "ストロングドローを使える")
    let sawDiscard = false
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        if (c.kind === "card" && !s.log.some((l) => l.includes("デッキの下に戻した")) && s.players.p2.trashCards.filter((x) => x === VANILLA).length < 2) {
            sawDiscard = true
            assert(s.players.p2.field.spirits.length === 1, "破棄を選ぶ間はまだ戻っていない")
        }
        assert(act(s, c.pid, c.kind === "card" ? { type: "resolveChoice", cardIndex: c.cardIndices![0]! } : { type: "resolveChoice", instanceId: c.candidates[0]! }) === null, "選択に答える")
    }
    assert(sawDiscard === interactive, "対話のときだけ破棄の選択が挟まる")
    assert(s.pendingChoice === null, "最後まで進む")
    assert(s.players.p2.trashCards.filter((x) => x === VANILLA).length === 2, "手札2枚の破棄が先に終わっている")
    assert(s.players.p2.hand.length === 0 && s.players.p2.field.spirits.length === 0, "残りの手札とスピリットが戻る")
    assert(s.effectDrawStreak === undefined, "集計が残らない")
}

console.log("=== 9. バースト効果のドローでも発揮し、集計が残らない ===")
{
    const s = game("case9")
    assert(getCard(KCMD).name === "キングスコマンド", "KCMD確認")
    put(s, "p1", KISHU, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p2.reserve = 0
    placeBurst(s, "p2", KCMD)
    fireBurstOnEvent(s, "p2", "opponentSummonEffectResolved", undefined, undefined, undefined)
    assert(s.log.some((l) => l.includes("3枚ドロー")), "バーストで3枚引いた")
    assert(s.players.p2.field.spirits.length === 0, "バーストの持ち主のスピリットが戻る")
    assert(s.effectDrawStreak === undefined, "集計が残らない")
}

console.log("=== 10. 「もう1度発揮」は別の発揮なので1枚＋1枚を足さない。断って終わっても集計が残らない ===")
for (const again of [true, false]) {
    const s = game(`case10-${again}`, true)
    assert(getCard(MESSIAH).name === "剣星メサイア・ドラゴン" && getCard(HOTJUP).name === "ホットジュピター・ドラゴン", "MESSIAH・HOTJUP確認")
    s.phase = "attack"
    put(s, "p1", KISHU, 1)
    const host = put(s, "p2", MESSIAH, 3)
    const brave = createInstance(HOTJUP, s.turn, 0)
    brave.braveCombined = true
    s.players.p2.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    assert(act(s, "p2", { type: "attack", instanceId: host.instanceId }) === null, "アタックする")
    let asked = false
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        const repeat = c.prompt.includes("もう1度")
        if (repeat) asked = true
        const no = repeat && !again
        const err = c.kind === "option"
            ? act(s, c.pid, no ? { type: "resolveChoice" } : { type: "resolveChoice", option: c.options![0]! })
            : act(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! })
        assert(err === null, `選択に答える（${c.prompt}）`)
    }
    assert(asked, "もう1度の確認が出た")
    assert(s.players.p2.hand.length === (again ? 2 : 1), `引いた枚数（実際=${s.players.p2.hand.length}）`)
    assert(s.players.p2.field.spirits.length === 1, "キシュードッグの効果は発揮しない")
    assert(s.effectDrawStreak === undefined, "集計が残らない")
}

console.log("=== 11. 戦国姫 瑞樹：アタックステップにマジックを使うと、効果発揮後に戦姫のスピリットカードを1枚戻す ===")
for (const phase of ["attack", "main"] as const) {
    const s = game(`case11-${phase}`)
    assert(getCard(RURI).name === "戦国姫 瑠璃" && getCard(RURI).family.includes("戦姫"), "RURI確認")
    s.phase = phase
    put(s, "p2", "BS32-038", 1)
    s.players.p2.trashCards = [VANILLA, RURI]
    s.players.p2.hand = [STRONG_DRAW]
    if (phase === "attack") {
        const atk = put(s, "p2", VANILLA, 1)
        assert(act(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "アタックする")
        assert(act(s, "p1", { type: "pass" }) === null, "相手のパスで自分の番になる")
        assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: atk.instanceId }) === null, "フラッシュで使う")
    } else {
        assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "メインで使う")
    }
    assert(s.players.p2.hand.includes(RURI) === (phase === "attack"), `戦姫が手札に戻るのはアタックステップだけ（${phase}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1397）")
