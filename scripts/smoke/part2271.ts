// smoke パート2271（BSC35-gw01 u01 10枚：BSC35-003・006・016・037・A005・A007・A008・A010・A013・A014。docs/design/BSC35_PLAN.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    fireStepTriggers,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { nexusKindRules } from "../../shared/rules"
import { hasGlobalConstraint } from "../../shared/rules/constraints"

const C003 = "BSC35-003" // ［スターフェス］フォンニーナ（黄・コスト4・Lv1:1/Lv2:2/Lv3:3）
const C006 = "BSC35-006" // ［スターフェス］ネイ・ランテイル（黄・コスト3・Lv1:1/Lv2:2/Lv3:3）
const C016 = "BSC35-016" // ［学園制服］アシュタリア…（黄・コスト3・Lv1:1/Lv2:3）
const C037 = "BSC35-037" // プロデューサーヘラ（黄・コスト3・創界神ネクサス Lv1:0/Lv2:3）
const A005 = "BSC35-A005" // ［ライラックプリズムコーデ］氷上スミレ（黄・コスト4・ルミナス）
const A007 = "BSC35-A007" // ［マーガレットプリズムコーデ］新条ひなき（黄・コスト4・ルミナス）
const A008 = "BSC35-A008" // ［サンライズコーデ］霧矢あおい（黄・コスト5・ソレイユ）
const A010 = "BSC35-A010" // ［サンセットコーデ］紫吹 蘭（黄・コスト5・ソレイユ）
const A013 = "BSC35-A013" // ［ヘヴンリールビーコーデ］天翔ひびき（黄・コスト7・アイビリーブ）
const A014 = "BSC35-A014" // ［グロリアスエメラルドコーデ］アリシア シャーロット（黄・コスト7・アイビリーブ）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GW_YELLOW = "BSC33-CP02" // プロデューサーリリ（黄1色・創界神ネクサス）
const BORUMI = "BSC33-021" // ［磨羯歌姫］ボル美（黄・コスト6・制服なし）
const ICHIGO4 = "SD50-011" // ［スターライト学園制服］星宮いちご（黄・コスト4）
const ICHIGO7 = "SD50-X01" // ［オーロラキスコーデ］星宮いちご（黄・コスト7）
const MAGIC_SEIREI = "SD50-CP03" // アイドル活動！（黄・マジック・系統：星麗）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・Lv3:1/BP6000）

console.log("=== 前提: カードの機械確認 ===")
{
    for (const [id, name] of [
        [C003, "［スターフェス］フォンニーナ"], [C006, "［スターフェス］ネイ・ランテイル"],
        [C016, "［学園制服］アシュタリア・インボルフィード・ラグランツェルミ"], [C037, "プロデューサーヘラ"],
        [A005, "［ライラックプリズムコーデ］氷上スミレ"], [A007, "［マーガレットプリズムコーデ］新条ひなき"],
        [A008, "［サンライズコーデ］霧矢あおい"], [A010, "［サンセットコーデ］紫吹 蘭"],
        [A013, "［ヘヴンリールビーコーデ］天翔ひびき"], [A014, "［グロリアスエメラルドコーデ］アリシア シャーロット"],
    ] as const) {
        assert(getCard(id).name === name, `${id} は ${name}`)
    }
    assert(getCard(C037).type === "nexus" && getCard(C037).nexusKind === "grandwalker", "037 は創界神ネクサス")
    assert(getCard(GW_YELLOW).colors.length === 1 && getCard(GW_YELLOW).colors[0] === "yellow", "BSC33-CP02 は黄1色")
    assert(!getCard(BORUMI).family.includes("制服") && getCard(BORUMI).name.includes("ボル美"), "BSC33-021 は制服なしのボル美")
    assert(getCard(ICHIGO4).cost === 4 && getCard(ICHIGO7).cost === 7, "星宮いちごはコスト4と7")
    assert(getCard(MAGIC_SEIREI).type === "magic" && getCard(MAGIC_SEIREI).family.includes("星麗"), "SD50-CP03 は星麗マジック")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 20
        p.hand = []
        p.tegamoto = []
        p.tegamotoFaceDown = []
        p.trashCards = []
        p.trashCores = 0
        p.excludedCards = []
        p.deck = Array.from({ length: 30 }, () => VANILLA)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
        p.soulCore = { zone: "reserve" }
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function summon(s: GameState, pid: PlayerId, cardId: string, cores?: number): void {
    s.players[pid].hand.unshift(cardId)
    const err = handleAction(s, pid, cores === undefined ? { type: "summon", handIndex: 0 } : { type: "summon", handIndex: 0, cores })
    assert(err === null, `${cardId} 召喚 (${err})`)
}

function putSoul(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
    refreshLevelAsOverrides(s)
}

console.log("=== 1. BSC35-003 フォンニーナ ===")
{
    // e1 動く：ソウルコアが置かれている間、相手の効果で破壊されない
    const s = game("003-e1")
    const me = putSpirit(s, "p1", C003, 1)
    putSoul(s, "p1", me)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "003-e1: 相手の破壊を受けない")
    // e1 動かない：ソウルコアが無ければ破壊される
    const sNo = game("003-e1-no")
    putSpirit(sNo, "p1", C003, 1)
    const oppNo = putSpirit(sNo, "p2", VANILLA, 1)
    resolveAction(sNo, "p2", oppNo, { type: "destroy", count: 1 })
    assert(sNo.players.p1.field.spirits.length === 0, "003-e1: ソウルコアなしでは破壊される")
    // e2 動く：Lv2アタック時、相手創界神のコア1個をボイドに置いて回復
    const s2 = game("003-e2")
    const atk = putSpirit(s2, "p1", C003, 2)
    const gw = putNexus(s2, "p2", GW_YELLOW, 2)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "003-e2: アタック")
    assert(atk.isRested === false && gw.cores === 1, `003-e2: 回復し相手創界神のコア-1 (rested=${atk.isRested}, gw=${gw.cores})`)
    // e2 動かない：相手創界神にコアが無ければ回復しない
    const s2No = game("003-e2-no")
    const atkNo = putSpirit(s2No, "p1", C003, 2)
    putNexus(s2No, "p2", GW_YELLOW, 0)
    s2No.phase = "attack"
    assert(handleAction(s2No, "p1", { type: "attack", instanceId: atkNo.instanceId }) === null, "003-e2-no: アタック")
    assert(atkNo.isRested === true, "003-e2: 払えなければ回復しない")
}

console.log("=== 2. BSC35-006 ネイ・ランテイル ===")
{
    // e1 動く：召喚時オープン3枚から黄1色の創界神ネクサスを手札へ
    const s = game("006-e1")
    s.players.p1.deck = [GW_YELLOW, VANILLA, VANILLA, ...s.players.p1.deck]
    summon(s, "p1", C006)
    assert(s.players.p1.hand.includes(GW_YELLOW), "006-e1: 黄1色創界神を手札に加えた")
    // e1 動かない：該当が無ければ加えない
    const sNo = game("006-e1-no")
    summon(sNo, "p1", C006)
    assert(sNo.players.p1.hand.length === 0, "006-e1: 該当なしでは加えない")
    // e2 動く／動かない：Lv2・3＋ソウルコアの間だけ相手の破壊を受けない
    const s2 = game("006-e2")
    const me = putSpirit(s2, "p1", C006, 2)
    putSoul(s2, "p1", me)
    const opp = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1 })
    assert(s2.players.p1.field.spirits.length === 1, "006-e2: Lv2で相手の破壊を受けない")
    const s2No = game("006-e2-no")
    const meNo = putSpirit(s2No, "p1", C006, 1)
    putSoul(s2No, "p1", meNo)
    const oppNo = putSpirit(s2No, "p2", VANILLA, 1)
    resolveAction(s2No, "p2", oppNo, { type: "destroy", count: 1 })
    assert(s2No.players.p1.field.spirits.length === 0, "006-e2: Lv1では破壊される")
}

console.log("=== 3. BSC35-016 アシュタリア（ボル美） ===")
{
    // e1 動く：手札にあるこのカードも「ボル美」として選べる
    const s = game("016-e1")
    const src = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C016]
    resolveAction(s, "p1", src, {
        type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1,
        pick: { cardType: "spirit", nameIncludes: "ボル美" },
    })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C016), "016-e1: 手札の016をボル美として召喚できる")
    // e2 動く：召喚時オープンから「プロデューサー」を含む創界神を手札へ
    const s2 = game("016-e2")
    s2.players.p1.deck = [C037, VANILLA, VANILLA, ...s2.players.p1.deck]
    summon(s2, "p1", C016)
    assert(s2.players.p1.hand.includes(C037), "016-e2: プロデューサーヘラを手札に加えた")
    // e3 動く：Lv2で相手に破壊されたとき手札に戻り、制服なしボル美を無償召喚
    const s3 = game("016-e3")
    putSpirit(s3, "p1", C016, 3)
    s3.players.p1.hand = [BORUMI]
    const opp = putSpirit(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp, { type: "destroy", count: 1 })
    assert(s3.players.p1.hand.includes(C016), "016-e3: このスピリットは手札に戻る")
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === BORUMI), "016-e3: ボル美をコストを支払わずに召喚")
    // e3 動かない：自分の効果による破壊では発揮しない
    const s3No = game("016-e3-no")
    const self = putSpirit(s3No, "p1", C016, 3)
    s3No.players.p1.hand = [BORUMI]
    resolveAction(s3No, "p1", self, { type: "destroy", side: "own", count: 1 })
    assert(s3No.players.p1.trashCards.includes(C016) && s3No.players.p1.hand.includes(BORUMI), "016-e3: 自分の破壊では戻らず召喚もしない")
}

console.log("=== 4. BSC35-037 プロデューサーヘラ ===")
{
    // 神託 動く：配置時デッキ上3枚の対象（詩姫）2枚分コア+2、詩姫召喚でさらに+1
    const s = game("037-oracle")
    s.players.p1.deck = [C003, C006, VANILLA, ...s.players.p1.deck]
    s.players.p1.hand = [C037]
    assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0, cores: 0 }) === null, "037 配置")
    const gw = s.players.p1.field.grandwalkers.find((x) => x.cardId === C037)!
    assert(gw !== undefined && gw.cores === 2, `037神託: 配置で対象2枚分コア+2 (cores=${gw?.cores})`)
    summon(s, "p1", C003)
    assert(gw.cores === 3, `037神託: 詩姫召喚でコア+1 (cores=${gw.cores})`)
    // e1 動く：神技2でBP3000の相手スピリットをBP-3000して破壊
    const s1 = game("037-e1")
    const gw1 = putNexus(s1, "p1", C037, 2)
    const atk = putSpirit(s1, "p1", VANILLA, 1)
    putSpirit(s1, "p2", C003, 1) // BP3000
    s1.phase = "attack"
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "037-e1: アタック")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "037-e1: 相手パス")
    assert(handleAction(s1, "p1", { type: "activateAbility", instanceId: gw1.instanceId, effectId: "BSC35-037-e1" }) === null, "037-e1: 神技起動")
    assert(s1.players.p2.field.spirits.length === 0 && gw1.cores === 0, "037-e1: BP0になって破壊、コア2個を支払った")
    // e2 動く／動かない：Lv2・相手メインの間だけ相手創界神のシンボル0固定が効く
    const s2 = game("037-e2")
    putNexus(s2, "p1", C037, 3)
    const foeGw = putNexus(s2, "p2", GW_YELLOW, 1)
    s2.turnPlayer = "p2"
    s2.phase = "main"
    refreshLevelAsOverrides(s2)
    assert(foeGw.symbolsZeroContinuous === true, "037-e2: 相手メインでシンボル0固定")
    s2.turnPlayer = "p1"
    refreshLevelAsOverrides(s2)
    assert(foeGw.symbolsZeroContinuous !== true, "037-e2: 自分メインでは効かない")
}

console.log("=== 5. BSC35-A005 氷上スミレ ===")
{
    // e1+e2 動く：最初のアタックでオープンから星麗マジックを手札へ＋回復
    const s = game("a005")
    const atk = putSpirit(s, "p1", A005, 3) // Lv2
    s.players.p1.deck = [MAGIC_SEIREI, VANILLA, ...s.players.p1.deck]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "A005: アタック")
    assert(s.players.p1.hand.includes(MAGIC_SEIREI), "A005-e1: 星麗マジックを手札に加えた")
    assert(atk.isRested === false, "A005-e2: 最初のアタックで回復")
    // e2 動かない：2回目のアタックでは回復しない
    const sNo = game("a005-e2-no")
    const first = putSpirit(sNo, "p1", VANILLA, 1)
    const atkNo = putSpirit(sNo, "p1", A005, 3)
    sNo.phase = "attack"
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: first.instanceId }) === null, "A005-e2-no: 1回目アタック")
    assert(handleAction(sNo, "p2", { type: "pass" }) === null, "A005-e2-no: 相手パス")
    assert(handleAction(sNo, "p1", { type: "pass" }) === null, "A005-e2-no: 自分パス")
    assert(handleAction(sNo, "p2", { type: "takeLife" }) === null, "A005-e2-no: ライフで受ける")
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: atkNo.instanceId }) === null, "A005-e2-no: 2回目アタック")
    assert(atkNo.isRested === true, "A005-e2: 2回目では回復しない")
}

console.log("=== 6. BSC35-A007 新条ひなき ===")
{
    // e1 動く：召喚時、手札のルミナス「氷上スミレ」を無償召喚
    const s = game("a007-e1")
    s.players.p1.hand = [A005]
    summon(s, "p1", A007)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === A005), "A007-e1: 氷上スミレを無償召喚")
    // e1 動かない：ルミナスでない名前違いは召喚しない
    const sNo = game("a007-e1-no")
    sNo.players.p1.hand = [A008]
    summon(sNo, "p1", A007)
    assert(!sNo.players.p1.field.spirits.some((x) => x.cardId === A008), "A007-e1: 霧矢あおいは召喚しない")
    // e2 動く：Lv2・自分アタックステップ、ルミナスはBP比べで破壊されない
    const s2 = game("a007-e2")
    putSpirit(s2, "p1", A007, 2) // Lv2
    const atk = putSpirit(s2, "p1", A005, 1) // BP3000
    const blk = putSpirit(s2, "p2", A013, 1) // BP7000
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "A007-e2: アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "A007-e2: 相手パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "A007-e2: 自分パス")
    assert(handleAction(s2, "p2", { type: "block", instanceId: blk.instanceId }) === null, "A007-e2: ブロック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "A007-e2: フラッシュ2相手パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "A007-e2: フラッシュ2自分パス")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === atk.instanceId), "A007-e2: BP負けでも破壊されない")
    // e2 動かない：Lv1ではBP比べで破壊される
    const s2No = game("a007-e2-no")
    putSpirit(s2No, "p1", A007, 1)
    const atkNo = putSpirit(s2No, "p1", A005, 1)
    const blkNo = putSpirit(s2No, "p2", A013, 1)
    s2No.phase = "attack"
    handleAction(s2No, "p1", { type: "attack", instanceId: atkNo.instanceId })
    handleAction(s2No, "p2", { type: "pass" })
    handleAction(s2No, "p1", { type: "pass" })
    handleAction(s2No, "p2", { type: "block", instanceId: blkNo.instanceId })
    handleAction(s2No, "p2", { type: "pass" })
    handleAction(s2No, "p1", { type: "pass" })
    assert(!s2No.players.p1.field.spirits.some((x) => x.instanceId === atkNo.instanceId), "A007-e2: Lv1ではBP比べで破壊される")
}

console.log("=== 7. BSC35-A008 霧矢あおい ===")
{
    // e1 動く：コスト5以下の星宮いちごと紫吹 蘭を1枚ずつ無償召喚
    const s = game("a008-e1")
    s.players.p1.hand = [ICHIGO4, A010]
    summon(s, "p1", A008)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === ICHIGO4), "A008-e1: 星宮いちごを無償召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === A010), "A008-e1: 紫吹 蘭を無償召喚")
    // e1 動かない：コスト6以上は召喚しない
    const sNo = game("a008-e1-no")
    sNo.players.p1.hand = [ICHIGO7]
    summon(sNo, "p1", A008)
    assert(!sNo.players.p1.field.spirits.some((x) => x.cardId === ICHIGO7), "A008-e1: コスト7は召喚しない")
    // e2 動く＋重複不可：Lv2が2体いてもソレイユのアタックでドロー1枚だけ
    const s2 = game("a008-e2")
    putSpirit(s2, "p1", A008, 2)
    putSpirit(s2, "p1", A008, 2)
    const atk = putSpirit(s2, "p1", A010, 1)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "A008-e2: アタック")
    assert(s2.players.p1.hand.length === 1, `A008-e2: 重複せず1枚ドロー (hand=${s2.players.p1.hand.length})`)
    // e2 動かない：Lv1ではドローしない
    const s2No = game("a008-e2-no")
    putSpirit(s2No, "p1", A008, 1)
    const atkNo = putSpirit(s2No, "p1", A010, 1)
    s2No.phase = "attack"
    assert(handleAction(s2No, "p1", { type: "attack", instanceId: atkNo.instanceId }) === null, "A008-e2-no: アタック")
    assert(s2No.players.p1.hand.length === 0, "A008-e2: Lv1ではドローしない")
}

console.log("=== 8. BSC35-A010 紫吹 蘭 ===")
{
    // e1 動く：コスト5以上の3名がそろう間、相手は効果でアタックステップを終了できない
    const s = game("a010-e1")
    putSpirit(s, "p1", A010, 1)
    putSpirit(s, "p1", ICHIGO7, 1)
    putSpirit(s, "p1", A008, 1)
    s.phase = "attack"
    assert(hasGlobalConstraint(s, "cantEndAttackStepByEffect"), "A010-e1: 3名そろいで終了できない")
    // e1 動かない：星宮いちごがコスト4以下では効かない
    const sNo = game("a010-e1-no")
    putSpirit(sNo, "p1", A010, 1)
    putSpirit(sNo, "p1", ICHIGO4, 1)
    putSpirit(sNo, "p1", A008, 1)
    sNo.phase = "attack"
    assert(!hasGlobalConstraint(sNo, "cantEndAttackStepByEffect"), "A010-e1: コスト4の星宮いちごでは効かない")
    // e2 動く：ソレイユのアタック時、BP5000の相手スピリットをBP-5000して破壊
    const s2 = game("a010-e2")
    const atk = putSpirit(s2, "p1", A010, 2) // Lv2
    putSpirit(s2, "p2", C003, 2) // BP5000
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "A010-e2: アタック")
    assert(s2.players.p2.field.spirits.length === 0, "A010-e2: BP0になって破壊")
    // e2 動かない：相手アルティメットには当たらない
    const s2No = game("a010-e2-no")
    const atkNo = putSpirit(s2No, "p1", A010, 2)
    const ult = putSpirit(s2No, "p2", ULT, 1)
    s2No.phase = "attack"
    assert(handleAction(s2No, "p1", { type: "attack", instanceId: atkNo.instanceId }) === null, "A010-e2-no: アタック")
    assert(s2No.players.p2.field.ultimates.length === 1 && effectiveBp(s2No, "p2", ult) === 6000, "A010-e2: アルティメットはBP-5000されない")
}

console.log("=== 9. BSC35-A013 天翔ひびき ===")
{
    // e1 動く／動かない：召喚時BP12000以下だけ破壊
    const s = game("a013-e1")
    putSpirit(s, "p2", C003, 3) // BP6000
    summon(s, "p1", A013)
    assert(s.players.p2.field.spirits.length === 0, "A013-e1: BP12000以下を破壊")
    const sNo = game("a013-e1-no")
    putSpirit(sNo, "p2", A013, 4) // BP13000
    summon(sNo, "p1", A013)
    assert(sNo.players.p2.field.spirits.length === 1, "A013-e1: BP13000は破壊しない")
    // e2 動く：アタックステップ開始時、トラッシュのコア5個をアリシアへ（ソウルコアは除く）
    const s2 = game("a013-e2")
    putSpirit(s2, "p1", A013, 1)
    const alicia = putSpirit(s2, "p1", A014, 1)
    s2.players.p1.trashCores = 6
    s2.players.p1.soulCore = { zone: "trash" }
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "A013-e2: アタックステップへ")
    assert(alicia.cores === 6, `A013-e2: ソウルコア以外の5個を置く (cores=${alicia.cores})`)
    assert(s2.players.p1.soulCore?.zone === "trash", "A013-e2: ソウルコアはトラッシュに残る")
    // e3 動く／動かない：Lv2の間アイビリーブは疲労状態の相手を指定アタックできる
    const s3 = game("a013-e3")
    putSpirit(s3, "p1", A013, 2) // Lv2
    const atk = putSpirit(s3, "p1", A014, 1)
    const foe = putSpirit(s3, "p2", VANILLA, 1)
    foe.isRested = true
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId, targetSpiritInstanceId: foe.instanceId }) === null, "A013-e3: 疲労状態を指定アタック")
    const s3No = game("a013-e3-no")
    putSpirit(s3No, "p1", A013, 1)
    const atkNo = putSpirit(s3No, "p1", A014, 1)
    const foeNo = putSpirit(s3No, "p2", VANILLA, 1)
    foeNo.isRested = true
    s3No.phase = "attack"
    assert(handleAction(s3No, "p1", { type: "attack", instanceId: atkNo.instanceId, targetSpiritInstanceId: foeNo.instanceId }) !== null, "A013-e3: Lv1では指定アタックできない")
}

console.log("=== 10. BSC35-A014 アリシア シャーロット ===")
{
    // e1 動く：召喚時ボイドからコア3個を自分以外の星麗へ
    const s = game("a014-e1")
    const ally = putSpirit(s, "p1", A013, 1)
    summon(s, "p1", A014)
    assert(ally.cores === 4, `A014-e1: 星麗の味方にコア+3 (cores=${ally.cores})`)
    // e1 動かない：星麗でない味方・自分自身には置かない
    const sNo = game("a014-e1-no")
    const vanilla = putSpirit(sNo, "p1", VANILLA, 1)
    summon(sNo, "p1", A014, 1)
    const self = sNo.players.p1.field.spirits.find((x) => x.cardId === A014)!
    assert(vanilla.cores === 1 && self.cores === 1, "A014-e1: 星麗以外と自分には置かない")
    // e2 動く：自分のエンドステップにアイビリーブすべて回復
    const s2 = game("a014-e2")
    const me = putSpirit(s2, "p1", A014, 1)
    const ally2 = putSpirit(s2, "p1", A013, 1)
    me.isRested = true
    ally2.isRested = true
    s2.phase = "end"
    fireStepTriggers(s2, "end")
    assert(!me.isRested && !ally2.isRested, "A014-e2: アイビリーブすべて回復")
    // e3a 動く：Lv2アタック時ボイドからコア1個を自分のスピリットへ
    const s3 = game("a014-e3a")
    const atk = putSpirit(s3, "p1", A014, 2)
    const before = s3.players.p1.field.spirits.reduce((n, x) => n + x.cores, 0)
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "A014-e3a: アタック")
    const after = s3.players.p1.field.spirits.reduce((n, x) => n + x.cores, 0)
    assert(after === before + 1, `A014-e3a: コア+1 (${before}→${after})`)
    // e3b 動く：Lv2ブロック時もコア+1
    const s3b = game("a014-e3b")
    const blk = putSpirit(s3b, "p1", A014, 2)
    const foe = putSpirit(s3b, "p2", VANILLA, 1)
    s3b.turnPlayer = "p2"
    s3b.phase = "attack"
    assert(handleAction(s3b, "p2", { type: "attack", instanceId: foe.instanceId }) === null, "A014-e3b: 相手アタック")
    handleAction(s3b, "p1", { type: "pass" })
    handleAction(s3b, "p2", { type: "pass" })
    const beforeB = blk.cores
    assert(handleAction(s3b, "p1", { type: "block", instanceId: blk.instanceId }) === null, "A014-e3b: ブロック")
    assert(blk.cores === beforeB + 1, `A014-e3b: ブロック時コア+1 (${beforeB}→${blk.cores})`)
    // e3 動かない：Lv1アタックでは置かない
    const s3No = game("a014-e3-no")
    const atkNo = putSpirit(s3No, "p1", A014, 1)
    s3No.phase = "attack"
    assert(handleAction(s3No, "p1", { type: "attack", instanceId: atkNo.instanceId }) === null, "A014-e3-no: アタック")
    assert(atkNo.cores === 1, "A014-e3: Lv1ではコアを置かない")
}

console.log("すべてのチェックに合格しました 🎉（part2271）")
