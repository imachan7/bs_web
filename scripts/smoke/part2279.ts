// smoke パート2279（BSC35 u06 2枚：BSC35-X03・XA01 と部品 B35-12・B35-13。docs/design/BSC35_PLAN.md・BSC35_PARTS.md）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const X03 = "BSC35-X03" // ［スターフェスの四魔女］マグノリリア・マイザー（黄・コスト5・星麗/詩姫/衣装）
const XA01 = "BSC35-XA01" // ［パステルパープルラインコーデ］姫石らき（黄・コスト4・星麗/詩姫/衣装）
const XA02 = "BSC35-XA02" // ［メロディダイヤモンドコーデ］友希あいね（星麗/衣装）
const AOI = "SD50-001" // ［スターライト学園制服］霧矢あおい（星麗/制服。【アイカツオンステージ】持ち）
const AOI_COSTUME = "SD50-002" // ［天の川コズミックコーデ］霧矢あおい（星麗/衣装）
const LION = "BS44-034" // 七大英雄獣ライオ・アイアース（セット中効果を受けないバースト。相手の召喚時発揮後に発動）
const WOLF = "BS29-017" // タテガミウルフ（剣獣。LION の耐性条件を満たすトラッシュの札）
const GOLEM = "BSC15-010" // ブリガン・ゴレム（自分のスピリット破壊後バーストで自身を召喚）
const TOPPA = "BS45-CP01" // 馬神 トッパ（創界神ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    for (const [id, name] of [
        [X03, "［スターフェスの四魔女］マグノリリア・マイザー"],
        [XA01, "［パステルパープルラインコーデ］姫石らき"],
        [XA02, "［メロディダイヤモンドコーデ］友希あいね"],
        [AOI, "［スターライト学園制服］霧矢あおい"],
        [AOI_COSTUME, "［天の川コズミックコーデ］霧矢あおい"],
        [LION, "七大英雄獣ライオ・アイアース"],
        [GOLEM, "ブリガン・ゴレム"],
        [TOPPA, "馬神 トッパ"],
    ] as const) {
        assert(getCard(id).name === name, `${id} は ${name}`)
    }
    assert(getCard(X03).family.includes("衣装") && getCard(XA01).family.includes("星麗"), "X03・XA01 は星麗/衣装")
    assert(getCard(AOI).family.includes("制服") && getCard(TOPPA).nexusKind === "grandwalker", "AOI は制服・TOPPA は創界神")
    assert(getCard(X03).team?.includes("トワイライトゴシック") === true, "X03 の team 欄が生成値どおり")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 14
        p.trashCores = 0
        p.hand = []
        p.tegamoto = []
        p.tegamotoFaceDown = []
        p.trashCards = []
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
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function spiritTrashCores(s: GameState, pid: PlayerId): number {
    return s.players[pid].field.spirits.reduce((n, i) => n + i.cores, 0) + s.players[pid].trashCores
}

console.log("=== 1. BSC35-X03 召喚時＋B35-12（効果を受けないバーストでも解決前に置く） ===")
{
    const s = game("x03-burst-pre")
    const gw = createInstance(TOPPA, s.turn, 6)
    s.players.p2.field.grandwalkers.push(gw)
    const wall = putSpirit(s, "p2", VANILLA, 5)
    s.players.p2.trashCores = 2
    s.players.p2.trashCards = [WOLF]
    placeBurst(s, "p2", LION)
    s.players.p1.hand = [X03]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "X03: 召喚")
    assert(gw.cores === 2, "X03: 相手の創界神ネクサスのコア4個をボイドに置いた")
    // バースト発動前に相手のスピリット/トラッシュから4個（5+2=7 → 3）。バースト自体は発動して召喚される
    assert(spiritTrashCores(s, "p2") === 3 + 1, "B35-12: バースト解決前に4個置かれた（召喚されたライオの維持コア1個を含む）")
    assert(s.players.p2.field.spirits.some((i) => i.cardId === LION), "B35-12: バーストは発動し、ライオが召喚された")
    assert(wall.cores + s.players.p2.trashCores === 3, "B35-12: 壁とトラッシュの合計は3個")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === X03, "B35-12: その後バースト効果と召喚時効果が解決した（X03はデッキの下へ）")

    // コアが3個しかなければ可能な限り置いて、バーストは発動する（Q12434）
    const sShort = game("x03-burst-pre-short")
    putSpirit(sShort, "p2", VANILLA, 2)
    sShort.players.p2.trashCores = 1
    sShort.players.p2.trashCards = [WOLF]
    placeBurst(sShort, "p2", LION)
    sShort.players.p1.hand = [X03]
    assert(handleAction(sShort, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "X03: 召喚（コア不足）")
    assert(sShort.players.p2.field.spirits.some((i) => i.cardId === LION), "B35-12: 3個しかなくてもバーストは発動する")
    assert(sShort.players.p2.trashCores === 0, "B35-12: トラッシュのコアも可能な限り置かれた")
}

console.log("=== 2. B35-12 動かない：次のステップ・相手のターン ===")
{
    // 次のステップ（アタックステップ）で発動したバーストでは置かない
    const s = game("x03-next-step")
    s.players.p1.hand = [X03]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "X03: メインで召喚")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    const victim = putSpirit(s, "p2", VANILLA, 1)
    const wall = putSpirit(s, "p2", VANILLA, 5)
    placeBurst(s, "p2", GOLEM)
    resolveAction(s, "p1", s.players.p1.field.spirits.find((i) => i.cardId === X03) ?? null, { type: "destroy", count: 1 }, victim.instanceId)
    assert(s.players.p2.field.spirits.some((i) => i.cardId === GOLEM), "次のステップでもバースト自体は発動する")
    assert(wall.cores === 5, "B35-12: 次のステップではコアを置かない")

    // 相手のターン（相手のメインステップ）でも置かない
    const sOpp = game("x03-opp-turn")
    sOpp.players.p1.hand = [X03]
    assert(handleAction(sOpp, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "X03: メインで召喚（相手ターン確認）")
    assert(handleAction(sOpp, "p1", { type: "nextPhase" }) === null, "アタックステップへ（相手ターン確認）")
    assert(handleAction(sOpp, "p1", { type: "endTurn" }) === null, "ターン終了")
    // 相手ターンのメインステップまで進める（ドロー等は盤面を固定し直す）
    sOpp.phase = "main"
    sOpp.turnPlayer = "p2"
    const victim2 = putSpirit(sOpp, "p2", VANILLA, 1)
    const wall2 = putSpirit(sOpp, "p2", VANILLA, 5)
    placeBurst(sOpp, "p2", GOLEM)
    resolveAction(sOpp, "p1", sOpp.players.p1.field.spirits.find((i) => i.cardId === X03) ?? null, { type: "destroy", count: 1 }, victim2.instanceId)
    assert(wall2.cores === 5, "B35-12: 相手のターンではコアを置かない")
}

console.log("=== 3. BSC35-X03 Lv2・3 フラッシュ（トラッシュの詩姫を無償召喚） ===")
{
    const s = game("x03-flash")
    s.phase = "attack"
    const x03 = putSpirit(s, "p1", X03, 2)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.trashCards = [XA01]
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "X03: アタック宣言でフラッシュを開く")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "X03: 相手パス")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: x03.instanceId, effectId: "BSC35-X03-e2" }) === null, "X03: フラッシュ起動")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === XA01), "X03: トラッシュの詩姫（コスト4）が召喚された")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: x03.instanceId, effectId: "BSC35-X03-e2" }) !== null, "X03: ターンに1回なので2回目は起動できない")
}

console.log("=== 4. BSC35-XA01 召喚時（オープン3枚） ===")
{
    const s = game("xa01-summon")
    s.players.p1.deck = [XA02, AOI, VANILLA, ...Array.from({ length: 27 }, () => VANILLA)]
    s.players.p1.hand = [XA01]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "XA01: 召喚")
    assert(s.players.p1.hand.includes(XA02), "XA01: 星麗1枚を手札に加えた")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === AOI), "XA01: 制服1枚をコストを支払わずに召喚した")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === VANILLA && s.players.p1.deck.length === 28, "XA01: 残りはデッキの下へ")

    // 手札が6枚以上では発揮しない
    const sFull = game("xa01-summon-full")
    sFull.players.p1.deck = [XA02, AOI, VANILLA, ...Array.from({ length: 27 }, () => VANILLA)]
    sFull.players.p1.hand = [XA01, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    assert(handleAction(sFull, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "XA01: 召喚（手札6枚）")
    assert(sFull.players.p1.deck.length === 30 && !sFull.players.p1.hand.includes(XA02), "XA01: 手札6枚ではオープンしない")
}

console.log("=== 5. BSC35-XA01 アタック時＋ターンに1回は召喚時と共通 ===")
{
    const s = game("xa01-attack")
    s.phase = "attack"
    const xa01 = putSpirit(s, "p1", XA01, 1)
    s.players.p1.deck = [XA02, AOI, VANILLA, ...Array.from({ length: 27 }, () => VANILLA)]
    assert(handleAction(s, "p1", { type: "attack", instanceId: xa01.instanceId }) === null, "XA01: アタック")
    assert(s.players.p1.hand.includes(XA02), "XA01: アタック時も星麗を手札に加えた")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === AOI), "XA01: アタック時も制服を召喚した")

    // 召喚時で使ったターンは、アタック時ではもう発揮しない
    const sOnce = game("xa01-once")
    sOnce.players.p1.deck = [XA02, AOI, VANILLA, XA02, AOI, VANILLA, ...Array.from({ length: 24 }, () => VANILLA)]
    sOnce.players.p1.hand = [XA01]
    assert(handleAction(sOnce, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "XA01: 召喚（1回目）")
    const summoned = sOnce.players.p1.field.spirits.find((i) => i.cardId === XA01)!
    assert(handleAction(sOnce, "p1", { type: "nextPhase" }) === null, "アタックステップへ（1回確認）")
    const deckBefore = sOnce.players.p1.deck.length
    assert(handleAction(sOnce, "p1", { type: "attack", instanceId: summoned.instanceId }) === null, "XA01: アタック（2回目）")
    assert(sOnce.players.p1.deck.length === deckBefore, "XA01: ターンに1回は召喚時・アタック時で共通")
}

console.log("=== 6. B35-13 【アイカツオンステージ】の変更 ===")
{
    // 動く：XA01 Lv2・自分のアタックステップ中、別のスピリットの【アイカツオンステージ】で
    // 同名を含まない星麗＋衣装（X03）を手元に置いて入れ替え召喚できる
    const s = game("aikatsu-change")
    s.phase = "attack"
    putSpirit(s, "p1", XA01, 2)
    const aoi = putSpirit(s, "p1", AOI, 2)
    s.players.p1.hand = [X03]
    assert(handleAction(s, "p1", { type: "attack", instanceId: aoi.instanceId }) === null, "B35-13: 霧矢あおいアタック")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === X03), "B35-13: 星麗＋衣装のX03が入れ替わって召喚された")
    assert(s.players.p1.hand.includes(AOI), "B35-13: 発揮したスピリットは手札に戻った")

    // 動かない：XA01 Lv1 では変更できず、元の pick（衣装の霧矢あおい）だけ
    const sLv1 = game("aikatsu-change-lv1")
    sLv1.phase = "attack"
    putSpirit(sLv1, "p1", XA01, 1)
    const aoiLv1 = putSpirit(sLv1, "p1", AOI, 2)
    sLv1.players.p1.hand = [X03]
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: aoiLv1.instanceId }) === null, "B35-13: 霧矢あおいアタック（XA01 Lv1）")
    assert(!sLv1.players.p1.field.spirits.some((i) => i.cardId === X03) && sLv1.players.p1.hand.includes(X03), "B35-13: Lv1では変更できない")
    assert(sLv1.players.p1.field.spirits.some((i) => i.cardId === AOI), "B35-13: Lv1では入れ替わらない")

    // 元の pick は残る：衣装の霧矢あおいでも入れ替えできる
    const sOrig = game("aikatsu-original")
    sOrig.phase = "attack"
    putSpirit(sOrig, "p1", XA01, 2)
    const aoiOrig = putSpirit(sOrig, "p1", AOI, 2)
    sOrig.players.p1.hand = [AOI_COSTUME]
    assert(handleAction(sOrig, "p1", { type: "attack", instanceId: aoiOrig.instanceId }) === null, "B35-13: 霧矢あおいアタック（元のpick）")
    assert(sOrig.players.p1.field.spirits.some((i) => i.cardId === AOI_COSTUME), "B35-13: 元のpickでも入れ替えできる")

    // 動かない：相手のアタックステップでは変更できない
    const sOpp = game("aikatsu-change-opp")
    sOpp.phase = "attack"
    sOpp.turnPlayer = "p2"
    putSpirit(sOpp, "p1", XA01, 2)
    const aoiOpp = putSpirit(sOpp, "p2", AOI, 2)
    sOpp.players.p2.hand = [X03]
    assert(handleAction(sOpp, "p2", { type: "attack", instanceId: aoiOpp.instanceId }) === null, "B35-13: 霧矢あおいアタック（相手ターン）")
    assert(!sOpp.players.p2.field.spirits.some((i) => i.cardId === X03), "B35-13: 相手のアタックステップでは変更できない")
}

console.log("=== 7. 対話：B35-12 の配分選択で中断し、答えて再開する ===")
{
    const s = game("x03-burst-pre-interactive", true)
    const wall = putSpirit(s, "p2", VANILLA, 5)
    s.players.p2.trashCores = 2
    s.players.p2.trashCards = [WOLF]
    placeBurst(s, "p2", LION)
    s.players.p1.hand = [X03]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "対話: X03召喚")
    let spreadAsked = 0
    for (let i = 0; i < 20 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.prompt.includes("コア除去")) {
            spreadAsked++
            assert(pc.pid === "p1", "対話: 配分を選ぶのはX03の持ち主")
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: wall.instanceId }) === null, "対話: 壁からコアを置く")
        } else if (pc.kind === "target") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates![0]! }) === null, "対話: 対象を選ぶ")
        } else if (pc.kind === "card") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 }) === null, "対話: カードを選ぶ")
        } else {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }) === null, "対話: 確認に答える")
        }
    }
    assert(spreadAsked > 0, "対話: 配分の選択が出た")
    assert(wall.cores === 1 && s.players.p2.trashCores === 2, "対話: 選んだとおり壁から4個置かれた")
    assert(s.players.p2.field.spirits.some((i) => i.cardId === LION), "対話: 再開してバーストが解決した")
}

console.log("=== 8. 対話：XA01 断ってもターンに1回を消費しない ===")
{
    const s = game("xa01-decline", true)
    s.players.p1.deck = [XA02, AOI, VANILLA, ...Array.from({ length: 27 }, () => VANILLA)]
    s.players.p1.hand = [XA01]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "対話: XA01召喚")
    assert(s.pendingChoice !== null, "対話: オープンの確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "対話: 断る")
    assert(s.players.p1.deck.length === 30, "対話: 断ればオープンしない")
    const xa01 = s.players.p1.field.spirits.find((i) => i.cardId === XA01)!
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "対話: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: xa01.instanceId }) === null, "対話: XA01アタック")
    assert(s.pendingChoice !== null, "対話: 断った後でもアタック時で確認が出る")
    for (let i = 0; i < 20 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.orderPick) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys }) === null, "対話: 順番を選ぶ")
        } else if (pc.kind === "card") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 }) === null, "対話: オープンしたカードを選ぶ")
        } else if (pc.kind === "target") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates![0]! }) === null, "対話: 対象を選ぶ（XA01）")
        } else {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }) === null, "対話: 確認に答える（XA01）")
        }
    }
    assert(s.players.p1.hand.includes(XA02), "対話: アタック時で星麗を手札に加えた")
}
