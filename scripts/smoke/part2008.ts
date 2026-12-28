// smoke パート2008（BS47 u02：11枚。BS47-X05・BS47-065 は部品不足で外した。docs/design/BS47_PLAN_basic.md）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"

const RED = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const SOUJU3 = "BSC15-008" // ネメアーリオン（想獣・コスト3・黄）
const SOUJU4 = "BSC20-016" // ツキウサギ（想獣・コスト4・黄）
const IGOU4 = "BS03-089" // ディープ・アーノルド（異合・コスト4・青）
const ULT4 = "BS29-044" // アルティメット・ボーン・トプス（アルティメット・コスト4）
const MAGIC = "BS01-114" // バスタースピア（赤マジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BS47-054").family.includes("想獣"), "BS47-054確認")
    assert(getCard("BS47-057").family.includes("光導") && getCard("BS47-057").cost === 3, "BS47-057確認")
    assert(getCard("BS47-092").braveKind === "imajin", "BS47-092確認")
    assert(getCard("BS47-RV005").type === "magic", "BS47-RV005確認")
    for (const id of ["BS47-061", "BS47-063", "BS47-064", "BS47-066", "BS47-068", "BS47-072"]) {
        assert(getCard(id).name.includes("神海"), `${id}確認`)
    }
    assert(getCard("BS47-085").type === "ultimate", "BS47-085確認")
    assert(getCard(SOUJU3).family.includes("想獣") && getCard(SOUJU3).cost === 3, "SOUJU3確認")
    assert(getCard(SOUJU4).family.includes("想獣") && getCard(SOUJU4).cost === 4, "SOUJU4確認")
    assert(getCard(IGOU4).family.includes("異合") && getCard(IGOU4).cost === 4, "IGOU4確認")
    assert(getCard(ULT4).type === "ultimate" && getCard(ULT4).cost === 4, "ULT4確認")
    assert(getCard(MAGIC).type === "magic", "MAGIC確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 30
        s.players[pid].life = 5
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].trashCores = 0
        s.players[pid].tegamoto = []
        s.players[pid].field.spirits = []
        s.players[pid].field.ultimates = []
        s.players[pid].field.nexuses = []
        s.players[pid].deck = Array.from({ length: 40 }, () => RED)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (getCard(cardId).type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function answerBurst(s: GameState, pid: PlayerId): void {
    if (s.pendingChoice?.pid === pid) {
        const opt = s.pendingChoice.options?.find((o) => o.includes("発動"))
        if (opt) handleAction(s, pid, { type: "resolveChoice", option: opt })
    }
}

console.log("=== 1. BS47-054: 想獣破壊バーストで2体手札へ＋アタック時想獣2枚まで召喚 ===")
{
    const s = game("u02-054")
    const victim = put(s, "p1", SOUJU3, 1)
    const e1 = put(s, "p2", RED, 1)
    const e2 = put(s, "p2", RED, 1)
    placeBurst(s, "p1", "BS47-054")
    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    answerBurst(s, "p1")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.length === 2, "相手2体を手札に戻す")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS47-054"), "バーストから召喚")
    void e1; void e2
    // 想獣でなければ「この効果発揮後」の召喚も起きず、トラッシュに置かれる（同じ文面の SD51-007 の Q17104）
    const s2 = game("u02-054-ng")
    const victim2 = put(s2, "p1", RED, 1)
    put(s2, "p2", RED, 1)
    placeBurst(s2, "p1", "BS47-054")
    destroySpirit(s2, "p1", victim2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    answerBurst(s2, "p1")
    assert(s2.players.p2.field.spirits.length === 1, "想獣でなければ手札に戻さない")
    assert(!s2.players.p1.field.spirits.some((x) => x.cardId === "BS47-054") && s2.players.p1.trashCards.includes("BS47-054"), "想獣でなければ召喚されずトラッシュに置かれる")
    // アタック時召喚（対話で2枚選ぶ）
    const s3 = game("u02-054-atk", true)
    const me3 = put(s3, "p1", "BS47-054", 2)
    s3.players.p1.hand = [SOUJU3, SOUJU4]
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId }) === null, "アタック宣言")
    for (let i = 0; i < 10 && s3.pendingChoice; i++) {
        const pc = s3.pendingChoice
        if (pc.kind === "card" && pc.cardIndices?.length) handleAction(s3, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0] ?? 0 })
        else if (pc.options?.length) handleAction(s3, pc.pid, { type: "resolveChoice", option: pc.options.find((o) => o.includes("召喚") || o.includes("発動")) ?? pc.options[0] ?? "" })
        else handleAction(s3, pc.pid, { type: "resolveChoice" })
    }
    assert(s3.players.p1.field.spirits.filter((x) => x.cardId === SOUJU3 || x.cardId === SOUJU4).length === 2, "手札の想獣2枚を召喚できる")
}

console.log("=== 2. BS47-057: 軽減全色・光導コア保護と残留・Lv3ブロックされない（2体以下） ===")
{
    const s = game("u02-057")
    put(s, "p1", RED, 1) // 赤シンボル
    assert(effectiveCost(s, "p1", getCard("BS47-057")) === 2, "軽減シンボルは赤としても扱える")
    const me = put(s, "p1", "BS47-057", 3)
    // 相手効果でコアを取り除いても1個残る
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 3 })
    assert(me.cores === 1, "光導コスト4以下は相手効果でコア1個より少なくならない")
    // 相手効果で破壊されても疲労状態で残る
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId) && me.isRested, "相手効果で破壊されても疲労状態で残る")
    // Lv3・光導2体以下でブロックされない／3体ではブロックできる
    const s2 = game("u02-057-block")
    const me2 = put(s2, "p1", "BS47-057", 5)
    const blocker = put(s2, "p2", RED, 1)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "Lv3アタック宣言")
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    assert(handleAction(s2, "p2", { type: "block", instanceId: blocker.instanceId }) !== null, "光導1体（2体以下）はブロックされない")
    const s3 = game("u02-057-block3")
    const me3 = put(s3, "p1", "BS47-057", 5)
    put(s3, "p1", "BS47-057", 1)
    put(s3, "p1", "BS47-057", 1)
    const blocker3 = put(s3, "p2", RED, 1)
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId }) === null, "光導3体でアタック宣言")
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    assert(handleAction(s3, "p2", { type: "block", instanceId: blocker3.instanceId }) === null, "光導3体ではブロックできる")
}

console.log("=== 3. BS47-092: 想獣コスト2/4/6/8合体・コスト0扱い・左右それぞれデッキ5枚破棄でブロック制限 ===")
{
    const s = game("u02-092", true)
    const left = put(s, "p1", SOUJU4, 1)
    const right = put(s, "p1", "BS47-054", 1) // 想獣コスト2
    const brave = createInstance("BS47-092", s.turn, 0)
    attachBrave(s, "p1", left, brave, { slot: "left" })
    attachBrave(s, "p1", right, brave, { slot: "right" })
    s.phase = "attack"
    const deckBefore = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId }) === null, "左合体ホストでアタック")
    // 左・右の確認に両方「発動する」で答える
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.options?.includes("発動する")) handleAction(s, pc.pid, { type: "resolveChoice", option: "発動する" })
        else break
    }
    assert(deckBefore - s.players.p1.deck.length === 5, `左合体でデッキ5枚破棄: ${deckBefore - s.players.p1.deck.length}`)
    const blocker = put(s, "p2", RED, 1)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) !== null, "Lv1の相手からはブロックされない")
    // 右合体ホストのアタックでも同じく5枚破棄（左右それぞれターン1回）
    const sR = game("u02-092-right", true)
    const leftR = put(sR, "p1", SOUJU4, 1)
    const rightR = put(sR, "p1", "BS47-054", 1)
    const braveR = createInstance("BS47-092", sR.turn, 0)
    attachBrave(sR, "p1", leftR, braveR, { slot: "left" })
    attachBrave(sR, "p1", rightR, braveR, { slot: "right" })
    sR.phase = "attack"
    const deckR = sR.players.p1.deck.length
    assert(handleAction(sR, "p1", { type: "attack", instanceId: rightR.instanceId }) === null, "右合体ホストでアタック")
    for (let i = 0; i < 6 && sR.pendingChoice; i++) {
        const pc = sR.pendingChoice
        if (pc.options?.includes("発動する")) handleAction(sR, pc.pid, { type: "resolveChoice", option: "発動する" })
        else break
    }
    assert(deckR - sR.players.p1.deck.length === 5, `右合体でデッキ5枚破棄: ${deckR - sR.players.p1.deck.length}`)
}

console.log("=== 4. BS47-RV005: 召喚時後バーストでトラッシュ整理＋フラッシュで黄以外封じ ===")
{
    const s = game("u02-rv005")
    placeBurst(s, "p1", "BS47-RV005")
    s.players.p1.trashCards = [MAGIC, RED, RED]
    s.players.p1.deck = Array.from({ length: 10 }, () => RED)
    // 相手が召喚時効果持ちを召喚する
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = ["BS01-030"] // グリプ・ハンズ（召喚時1ドロー）
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手がスピリットを召喚")
    answerBurst(s, "p1")
    for (let i = 0; i < 8 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.options?.length) handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options.find((o) => o.includes("発揮") || o.includes("支払") || o.includes("発動")) ?? pc.options[pc.options.length - 1] ?? "" })
        else if (pc.kind === "card" && pc.cardIndices?.length) handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0] ?? 0 })
        else handleAction(s, pc.pid, { type: "resolveChoice" })
    }
    assert(s.players.p1.deck[0] === MAGIC, "トラッシュのマジック1枚をデッキの上へ")
    assert(!s.players.p1.trashCards.includes(RED) && s.players.p1.deck.slice(-2).every((c) => c === RED), "残りのトラッシュはデッキの下へ")
    // フラッシュ単体
    const s2 = game("u02-rv005-flash")
    const atk = put(s2, "p1", SOUJU3, 1) // 黄
    const redEnemy = put(s2, "p2", RED, 1)
    put(s2, "p1", "BS47-054", 1) // 黄シンボル
    s2.players.p1.hand = ["BS47-RV005"]
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "黄スピリットでアタック")
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    assert(handleAction(s2, "p2", { type: "block", instanceId: redEnemy.instanceId }) !== null, "黄以外はブロックできない")
}

console.log("=== 5. BS47-061/068: アタック時ドロー→破棄（神海ならシンボル0）・【粉砕】 ===")
{
    const s = game("u02-061", true)
    const me = put(s, "p1", "BS47-061", 1)
    s.players.p1.hand = ["BS47-063"]
    const oppDeck = s.players.p2.deck.length
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック宣言")
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "card" && pc.cardIndices?.length) {
            const idx = pc.cardIndices.find((i2) => s.players.p1.hand[i2]?.includes("神海") || s.players.p1.hand[i2] === "BS47-063") ?? pc.cardIndices[0]
            handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: idx ?? 0 })
        } else if (pc.options?.length) handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0] ?? "" })
        else break
    }
    assert(s.players.p1.trashCards.includes("BS47-063"), "神海を含むカードを破棄した")
    assert(oppDeck - s.players.p2.deck.length === 1, "【粉砕】Lv1で相手デッキ1枚破棄")
    const s2 = game("u02-068")
    const me2 = put(s2, "p1", "BS47-068", 2)
    s2.players.p1.hand = [RED]
    const oppDeck2 = s2.players.p2.deck.length
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "068アタック宣言")
    assert(s2.players.p1.hand.length === 2, "2枚ドローして1枚破棄")
    assert(oppDeck2 - s2.players.p2.deck.length === 2, "【粉砕】Lv2で相手デッキ2枚破棄")
}

console.log("=== 6. BS47-063: 神海アタックでデッキ破棄・コスト3/4破壊・最高Lv扱い ===")
{
    const s = game("u02-063")
    const me = put(s, "p1", "BS47-063", 3)
    const ally = put(s, "p1", "BS47-061", 1)
    const enemy = put(s, "p2", IGOU4, 1) // コスト4
    const oppDeck = s.players.p2.deck.length
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: ally.instanceId }) === null, "神海の味方でアタック")
    assert(oppDeck - s.players.p2.deck.length === 3, "神海アタック時に相手デッキ1枚破棄＋最高Lv扱い（Lv2）の【粉砕】2枚")
    const s2 = game("u02-063-atk", true)
    const me2 = put(s2, "p1", "BS47-063", 1)
    const enemy2 = put(s2, "p2", IGOU4, 1)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "063アタック宣言")
    for (let i = 0; i < 6 && s2.pendingChoice; i++) {
        const pc = s2.pendingChoice
        if (pc.options?.includes("発動する")) handleAction(s2, pc.pid, { type: "resolveChoice", option: "発動する" })
        else if (pc.kind === "target" && pc.candidates?.includes(enemy2.instanceId)) handleAction(s2, pc.pid, { type: "resolveChoice", instanceId: enemy2.instanceId })
        else break
    }
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === enemy2.instanceId), "コスト4のスピリットを破壊できる")
    void me; void enemy
}

console.log("=== 7. BS47-064: アタック時コア配置（神海へ置くことでシンボル0）・【粉砕】 ===")
{
    const s = game("u02-064", true)
    const me = put(s, "p1", "BS47-064", 1)
    const ally = put(s, "p1", "BS47-061", 1)
    const oppDeck = s.players.p2.deck.length
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック宣言")
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.options?.length) handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options.find((o) => o.includes("置く") || o.includes("発動")) ?? pc.options[0] ?? "" })
        else if (pc.kind === "target" && pc.candidates?.includes(ally.instanceId)) handleAction(s, pc.pid, { type: "resolveChoice", instanceId: ally.instanceId })
        else break
    }
    assert(me.cores === 2, `自身にコア1個: ${me.cores}`)
    assert(ally.cores === 2, `他の神海にもコア1個: ${ally.cores}`)
    assert(oppDeck - s.players.p2.deck.length === 1, "【粉砕】Lv1で1枚破棄")
}

console.log("=== 8. BS47-066: コスト3以下スピリット／コスト4以下アルティメット破壊でコア ===")
{
    const s = game("u02-066", true)
    const me = put(s, "p1", "BS47-066", 3)
    const enemy = put(s, "p2", RED, 1)
    const ult = put(s, "p2", ULT4, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "Lv2アタック宣言")
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.options?.includes("発動する")) handleAction(s, pc.pid, { type: "resolveChoice", option: "発動する" })
        else if (pc.kind === "target" && pc.candidates?.length) handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0] ?? "" })
        else break
    }
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === enemy.instanceId), "コスト3以下の相手スピリットを破壊")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === ult.instanceId), "コスト4以下の相手アルティメットを破壊")
    assert(me.cores === 5, `破壊2回でコア2個: ${me.cores}`)
}

console.log("=== 9. BS47-072: 煌臨・煌臨時破壊とシンボル0選択・Lv3デッキ5枚破棄 ===")
{
    const s = game("u02-072", true)
    const host = put(s, "p1", IGOU4, 2)
    const atk = put(s, "p1", RED, 1)
    const enemy = put(s, "p2", RED, 1)
    s.players.p1.hand = ["BS47-072"]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "異合コスト4へ煌臨")
    for (let i = 0; i < 8 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target" && pc.candidates?.includes(enemy.instanceId)) handleAction(s, pc.pid, { type: "resolveChoice", instanceId: enemy.instanceId })
        else if (pc.options?.length) handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0] ?? "" })
        else break
    }
    assert(host.cardId === "BS47-072", "煌臨先が072になる")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === enemy.instanceId), "煌臨時にコスト6以下を破壊")
    const s2 = game("u02-072-lv3")
    const me2 = put(s2, "p1", "BS47-072", 5)
    const oppDeck = s2.players.p2.deck.length
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "Lv3アタック宣言")
    assert(oppDeck - s2.players.p2.deck.length === 5, "相手デッキ5枚破棄")
}

console.log("=== 10. BS47-085: 召喚条件・召喚時破壊・メイン青シンボル追加・コア下限4 ===")
{
    const s = game("u02-085")
    s.players.p1.life = 1
    s.players.p1.hand = ["BS47-085"]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) !== null, "ライフ1では召喚できない")
    s.players.p1.life = 5
    const enemy = put(s, "p2", RED, 1)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ライフ2以上で召喚できる")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === enemy.instanceId), "召喚時にコスト5以下を破壊")
    const me = s.players.p1.field.ultimates.find((x) => x.cardId === "BS47-085")
    assert(me !== undefined, "場にいる")
    if (me) {
        me.cores = 5
        resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 3, filter: { kinds: ["ultimate"] } })
        assert(me.cores === 4, `Lv4以上は相手効果でコア4個が下限: ${me.cores}`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part2008）")
