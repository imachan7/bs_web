// smoke パート2182（#2386 WAVE1 u01：BS48-002・032・037・039・041・054・060・089・091・096・RV003・RV004・SP01）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const PLAIN_NEXUS = "BS01-099" // 通常ネクサス
const RED_GW = "SD43-CP01" // 馬神 弾（赤1色創界神）
const GREEN_GW = "BS47-X07" // 創界神ホルス（緑1色創界神）
const WHITE_GW = "BS46-X11" // 創界神アテナ（白1色創界神）
const SETO = "BS45-X09" // 創界神セト（青1色創界神）
const BRAVE = "BS30-065" // 星銃剣アンタレス（ブレイヴ）
const ULT = "BS29-041" // アルティメットカード
const GAKU_MAGIC = "BS48-094" // アイリスフィールド（系統：楽族のマジック）
const SAKAI = "BS45-056" // 砂海兵スナケッド
const KOUTETSU = "SD46-006" // 鋼鉄雷機士リコスピロス

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BS48-002").name === "牙狼竜バクティー", "002")
    assert(getCard("BS48-037").name === "天空勇士ブルーヘロン" && getCard("BS48-039").name === "英雄獣ベア・カドモス", "037・039")
    assert(getCard("BS48-041").name === "鋼鉄乙女003クレッサ" && getCard("BS48-054").name === "神華の妖精リコリス", "041・054")
    assert(getCard("BS48-060").name === "砂海賊アイベクシード" && getCard("BS48-089").name === "シヴァカタストロフィー", "060・089")
    assert(getCard("BS48-091").name === "タービュランスリボン" && getCard("BS48-096").name === "スプラッシングホーン", "091・096")
    assert(getCard("BS48-RV003").name === "小凰ニックス" && getCard("BS48-RV004").name === "電人トレイン", "RV003・RV004")
    assert(getCard("BS48-SP01").name === "馬神 弾" && getCard("BS48-SP01").nexusKind === "grandwalker", "SP01")
    assert(getCard(ULT).type === "ultimate" && getCard(GAKU_MAGIC).family.includes("楽族"), "補助カード")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 15
        s.players[pid].hand = []
        s.players[pid].deck = Array.from({ length: 30 }, () => VANILLA)
        s.players[pid].soulCore = { zone: "reserve" }
    }
    return s
}
function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putGW(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function toFlash(s: GameState) {
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    return atk
}

console.log("=== BS48-002 召喚時：相手ネクサス破壊＋赤創界神コア1個でBP6000以下破壊 ===")
{
    const s = game("2182-002")
    const gw = putGW(s, "p1", RED_GW, 2)
    putNexus(s, "p2", PLAIN_NEXUS, 1)
    putSpirit(s, "p2", VANILLA, 1)
    const me = putSpirit(s, "p1", "BS48-002", 1)
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p2.field.nexuses.length === 0, "相手のネクサス1つを破壊")
    assert(s.players.p2.field.spirits.length === 0 && gw.cores === 1, "赤創界神コア1個をボイドに置きBP6000以下を破壊")
    const s2 = game("2182-002b")
    putNexus(s2, "p2", PLAIN_NEXUS, 1)
    putSpirit(s2, "p2", VANILLA, 1)
    const me2 = putSpirit(s2, "p1", "BS48-002", 1)
    fireSummonTrigger(s2, "p1", me2)
    assert(s2.players.p2.field.nexuses.length === 0 && s2.players.p2.field.spirits.length === 1, "赤創界神が無ければ後半は払えない")
}

console.log("=== BS48-037 召喚時コア配置＋アタック時重疲労（封印中+1体） ===")
{
    const s = game("2182-037")
    const gw = putGW(s, "p1", GREEN_GW, 1)
    const me = putSpirit(s, "p1", "BS48-037", 1)
    fireSummonTrigger(s, "p1", me)
    assert(me.cores === 2 && gw.cores === 2, "自身と緑1色創界神にコア1個ずつ")
    const s2 = game("2182-037b")
    const me2 = putSpirit(s2, "p1", "BS48-037", 3) // Lv2
    const a = putSpirit(s2, "p2", VANILLA, 1)
    const b = putSpirit(s2, "p2", VANILLA, 1)
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(((a.heavyRested === true) !== (b.heavyRested === true)), "封印中でなければ1体だけ重疲労")
    const s3 = game("2182-037c")
    s3.players.p1.soulCore = { zone: "life" }
    const me3 = putSpirit(s3, "p1", "BS48-037", 3)
    const c = putSpirit(s3, "p2", VANILLA, 1)
    const d = putSpirit(s3, "p2", VANILLA, 1)
    fireTrigger(s3, "p1", me3, "onAttack")
    assert(c.heavyRested === true && d.heavyRested === true, "封印中は2体重疲労")
}

console.log("=== BS48-039 手札耐性＋アタック時疲労2体・バースト封じ＋合体中フラッシュ封じ ===")
{
    const s = game("2182-039")
    const me = putSpirit(s, "p1", "BS48-039", 1)
    const a = putSpirit(s, "p2", VANILLA, 1)
    const b = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(a.isRested && b.isRested, "相手スピリット2体を疲労")
    assert(s.timedEffects.some((t) => t.content.some((c) => c.type === "battleLock" && c.lock === "burst")), "このバトルの間バースト封じ")
    const s2 = game("2182-039b")
    const gw = putGW(s2, "p1", GREEN_GW, 4)
    const me2 = putSpirit(s2, "p1", "BS48-039", 3) // Lv2
    const br = createInstance(BRAVE, s2.turn, 0)
    attachBrave(s2, "p1", me2, br)
    putSpirit(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(gw.cores === 1, "合体中Lv2：緑1色創界神コア3個消費")
    assert(s2.timedEffects.some((t) => t.content.some((c) => c.type === "battleLock" && c.lock === "allFlash")), "相手はフラッシュ効果を使えない")
    const s3 = game("2182-039c")
    const gw3 = putGW(s3, "p1", GREEN_GW, 4)
    const me3 = putSpirit(s3, "p1", "BS48-039", 3)
    fireTrigger(s3, "p1", me3, "onAttack")
    assert(gw3.cores === 4, "合体していなければ後半は発揮しない")
}

{
    const s = game("2182-039hand")
    s.players.p1.hand = ["BS48-039", VANILLA]
    const opp = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "discard", from: "hand", side: "opponent", count: 2 })
    assert(s.players.p1.hand.includes("BS48-039") && !s.players.p1.hand.includes(VANILLA), "手札のBS48-039は相手の破棄効果を受けない")
}

console.log("=== BS48-041 召喚時アテナ回収＋アタックステップ鋼鉄BP+2000 ===")
{
    const s = game("2182-041")
    s.players.p1.deck = [WHITE_GW, VANILLA, WHITE_GW, VANILLA, ...s.players.p1.deck]
    const me = putSpirit(s, "p1", "BS48-041", 1)
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.hand.filter((x) => x === WHITE_GW).length === 2, "創界神アテナすべてを手札に加える")
    const s2 = game("2182-041b")
    putSpirit(s2, "p1", "BS48-041", 3) // Lv2
    const ally = putSpirit(s2, "p1", KOUTETSU, 1)
    const base = getCard(KOUTETSU).levels[0]!.bp
    s2.phase = "attack"
    refreshLevelAsOverrides(s2)
    assert(effectiveBp(s2, "p1", ally) === base + 2000, "アタックステップ中、鋼鉄スピリットBP+2000")
    s2.phase = "main"
    assert(effectiveBp(s2, "p1", ally) === base, "メインステップでは上がらない")
}

console.log("=== BS48-054 楽族マジック数だけ手札戻し＋相手創界神コアで回復 ===")
{
    const s = game("2182-054")
    for (let i = 0; i < 2; i++) s.players.p1.field.magics.push(createInstance(GAKU_MAGIC, s.turn, 0))
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    const me = putSpirit(s, "p1", "BS48-054", 1)
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.hand.length === 2, "楽族マジック2枚につき2体手札に戻す")
    const s2 = game("2182-054b")
    const ogw = putGW(s2, "p2", RED_GW, 2)
    const me2 = putSpirit(s2, "p1", "BS48-054", 3, true) // Lv2疲労
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(me2.isRested === false && ogw.cores === 1, "相手創界神コア1個をボイドに置き回復")
}

console.log("=== BS48-060 ドロー2・破棄2・砂海2枚で追加ドロー＋小界放セト ===")
{
    const s = game("2182-060")
    s.players.p1.deck = [SAKAI, SAKAI, VANILLA, ...s.players.p1.deck]
    const me = putSpirit(s, "p1", "BS48-060", 1)
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === VANILLA, "砂海2枚引いて2枚破棄し1枚追加ドロー")
    const s2 = game("2182-060b")
    s2.players.p1.deck = [SAKAI, VANILLA, VANILLA, ...s2.players.p1.deck]
    const me2 = putSpirit(s2, "p1", "BS48-060", 1)
    fireSummonTrigger(s2, "p1", me2)
    assert(s2.players.p1.hand.length === 0, "砂海が1枚だけなら追加ドローなし")
    const s3 = game("2182-060c")
    const seto = putGW(s3, "p1", SETO, 3)
    const me3 = putSpirit(s3, "p1", "BS48-060", 3) // Lv2
    putSpirit(s3, "p2", VANILLA, 1)
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId })
    assert(seto.cores === 2 && s3.players.p1.trashCores === 1, "セトのコア1個を自分のトラッシュに置く")
}

console.log("=== BS48-089 フラッシュ：全員コア1個化＋裏向き手元3枚でライフガード ===")
{
    const s = game("2182-089")
    const a = putSpirit(s, "p2", VANILLA, 3)
    const b = putSpirit(s, "p2", VANILLA, 2)
    s.players.p1.tegamotoFaceDown = [VANILLA, VANILLA, VANILLA]
    toFlash(s)
    s.players.p1.hand.push("BS48-089")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    assert(a.cores === 1 && b.cores === 1, "相手すべてコア1個になるようリザーブへ")
    assert(s.timedEffects.some((t) => t.content.some((c) => c.type === "playerRule" && c.rule.type === "lifeGuard")), "裏向き3枚でライフガード付与")
    const s2 = game("2182-089b")
    putSpirit(s2, "p2", VANILLA, 3)
    s2.players.p1.tegamotoFaceDown = [VANILLA, VANILLA]
    toFlash(s2)
    s2.players.p1.hand.push("BS48-089")
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s2.timedEffects.some((t) => t.content.some((c) => c.type === "playerRule" && c.rule.type === "lifeGuard")), "裏向き2枚ではライフガードなし")
}

console.log("=== BS48-091 フラッシュ：合体していない相手を戻すと白創界神+1 ===")
{
    const s = game("2182-091")
    const gw = putGW(s, "p1", WHITE_GW, 1)
    putSpirit(s, "p2", VANILLA, 1)
    toFlash(s)
    s.players.p1.hand.push("BS48-091")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    assert(s.players.p2.hand.includes(VANILLA) && gw.cores === 2, "合体していない相手を手札に戻し白創界神+1")
    const s2 = game("2182-091b")
    const gw2 = putGW(s2, "p1", WHITE_GW, 1)
    const host = putSpirit(s2, "p2", "BS32-050", 1)
    attachBrave(s2, "p2", host, createInstance(BRAVE, s2.turn, 0))
    toFlash(s2)
    s2.players.p1.hand.push("BS48-091")
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p2.hand.includes("BS32-050") && gw2.cores === 1, "合体している相手を戻しても白創界神は増えない")
}

{
    const s = game("2182-091burst")
    const gw = putGW(s, "p1", WHITE_GW, 1)
    placeBurst(s, "p1", "BS48-091")
    const atk = putSpirit(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "takeLife" })
    assert(s.players.p2.hand.includes(VANILLA) && gw.cores === 2, "バースト：アタックステップ終了後コストを払いフラッシュ効果（戻し＋白創界神+1）")
}

console.log("=== BS48-096 最もコストの低い相手を破壊＋青1色創界神コアで手札に戻る ===")
{
    const s = game("2182-096")
    const gw = putGW(s, "p1", SETO, 2)
    putSpirit(s, "p2", VANILLA, 1) // コスト1
    putSpirit(s, "p2", "BS48-002", 1) // コスト3
    toFlash(s)
    s.players.p1.hand.push("BS48-096")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === "BS48-002", "最もコストの低い1体を破壊")
    assert(s.players.p1.hand.includes("BS48-096") && gw.cores === 1, "コスト3以下スピリット破壊で青1色創界神コア1個払い手札に戻る")
}

{
    // スピリット状態のブレイヴもスピリットとして破壊している。コスト4以上のスピリットでは戻らない
    const BRAVE3 = "BS12-059" // ショゴルス（ブレイヴ・コスト3）
    assert(getCard(BRAVE3).type === "brave" && getCard(BRAVE3).cost === 3, "コスト3のブレイヴ")
    for (const [target, returns] of [[BRAVE3, true], ["BS48-037", false]] as const) {
        const s = game(`2182-096-${target}`)
        const gw = putGW(s, "p1", SETO, 2)
        putSpirit(s, "p2", target, 3)
        toFlash(s)
        s.players.p1.hand.push("BS48-096")
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
        assert(s.players.p2.field.spirits.length === 0, `${getCard(target).name}を破壊`)
        assert(s.players.p1.hand.includes("BS48-096") === returns && gw.cores === (returns ? 1 : 2), returns ? "スピリット状態のブレイヴ（コスト3）の破壊でも手札に戻る" : "コスト5のスピリットの破壊では戻らない")
    }
}

console.log("=== BS48-RV003/RV004 オープン4枚：アルティメットか1コストで創界神 ===")
for (const [cid, gwId] of [["BS48-RV003", GREEN_GW], ["BS48-RV004", WHITE_GW]] as const) {
    const s = game(`2182-${cid}`)
    s.players.p1.deck = [ULT, VANILLA, VANILLA, VANILLA, ...s.players.p1.deck]
    const me = putSpirit(s, "p1", cid, 1)
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.hand.includes(ULT), `${cid}: アルティメットカードを手札に加える`)
    const s2 = game(`2182-${cid}b`)
    s2.players.p1.deck = [gwId, VANILLA, VANILLA, VANILLA, ...s2.players.p1.deck]
    const reserveBefore = s2.players.p1.reserve
    const me2 = putSpirit(s2, "p1", cid, 1)
    fireSummonTrigger(s2, "p1", me2)
    assert(s2.players.p1.hand.includes(gwId), `${cid}: 1コスト支払って創界神ネクサスカードを手札に加える`)
    assert(s2.players.p1.reserve + s2.players.p1.trashCores >= reserveBefore - 1, `${cid}: 支払いは1コスト`)
}

console.log("=== BS48-SP01 神技・神域（SD43-CP01と同形） ===")
{
    const s = game("2182-sp01")
    const gw = putGW(s, "p1", "BS48-SP01", 3)
    putSpirit(s, "p2", VANILLA, 1) // BP2000以下
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS48-SP01-e1" }) === null, "神技発揮")
    assert(gw.cores === 1 && s.players.p2.field.spirits.length === 0, "コア2個をボイドに置きBP4000以下を破壊")
    const s2 = game("2182-sp01b")
    const gw2 = putGW(s2, "p1", "BS48-SP01", 3)
    putNexus(s2, "p2", PLAIN_NEXUS, 1)
    handleAction(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "BS48-SP01-e1" })
    assert(s2.players.p2.field.nexuses.length === 0, "相手のネクサス1つを破壊する択")
}

// BS48-089 e1/e2：発生源カード（ナタラージャ／シヴァ）は未収録のため同名のテストカードで発火させる
console.log("=== BS48-089 e1/e2 オープン・神託落ち回収 ===")
{
    const mk = (cardId: string, name: string, type: "spirit" | "nexus"): CardData => ({
        cardId, name, type, colors: ["purple"], cost: 3, reduction: [], family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }, { level: 2, cores: 3, bp: 5000 }],
        symbol: ["purple"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
    } as CardData)
    CARD_DB.set("TEST-2182-NATA", mk("TEST-2182-NATA", "ゴッドシーカー 舞踊龍ナタラージャ", "spirit"))
    const shiva = mk("TEST-2182-SHIVA", "破壊の創界神シヴァ", "nexus")
    shiva.nexusKind = "grandwalker"
    shiva.oracle = { targets: [{ cardType: "spirit", family: ["死竜"], cost: { min: 3 } }], limit: null }
    CARD_DB.set("TEST-2182-SHIVA", shiva)
    const s = game("2182-089e1")
    const gw = putGW(s, "p1", RED_GW, 0)
    const nata = putSpirit(s, "p1", "TEST-2182-NATA", 1)
    s.players.p1.deck = ["BS48-089", VANILLA, ...s.players.p1.deck]
    resolveAction(s, "p1", nata, { type: "revealOpen", count: 2 })
    assert(s.players.p1.hand.includes("BS48-089") && gw.cores === 1, "ナタラージャのオープンで手札に加わり創界神+1")
    const s2 = game("2182-089e2")
    const gw2 = putGW(s2, "p1", RED_GW, 0)
    s2.players.p1.deck = ["BS48-089", VANILLA, VANILLA, ...s2.players.p1.deck]
    s2.players.p1.hand.push("TEST-2182-SHIVA")
    assert(handleAction(s2, "p1", { type: "setNexus", handIndex: 0 }) === null, "シヴァ配置で神託3枚落とし")
    assert(s2.players.p1.hand.includes("BS48-089") && gw2.cores === 1, "シヴァの神託落ちから手札へ回収し創界神+1")
}

console.log("すべてのチェックに合格しました 🎉（part2182）")
