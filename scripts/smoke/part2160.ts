// smoke パート2160（BS49 u03：裏向きの手元の部品＋4枚 BS49-RV003・BS49-X02・BS49-019・BS49-037）
import { assert, createGame, createInstance, getCard, handleAction, placeBurst, refreshLevelAsOverrides, resolveAction } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instCostWithoutBraves, instanceSymbolColors } from "../../shared/rules"

const OBSIDIAN = "BS49-RV003" // 黒壬龍オブシディアン・ドラゴン（紫・コスト5・天渡/死竜）
const RAKTA = "BS49-X02" // 時空の破壊魔龍ラクタ・ヴィージャ（紫・コスト4・天渡/死竜）
const KATAK = "BS49-019" // カタックドラゴン（紫・コスト4・死竜）
const ATALANTE = "BS49-037" // アルゴの英雄獣アタランテー（緑・コスト7・界渡/勇傑/剣獣）

const RED1 = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BURNING = "BS21-073" // バーニングフォース（赤・フラッシュ：BP4000以下の相手スピリット1体破壊）
const WHITE6_IMMUNE = "BS04-043" // ワルキューレ・ヒルド（白・コスト6・相手のスピリット/マジック効果を受けない）
const WHITE6_HEAVY_GREEN = "BS14-042" // 鉄の機人モージ（白・コスト6・【重装甲：緑/青】）
const BURST_DESTROY = "BS14-091" // 双光気弾（赤・バースト：相手による自分のスピリット破壊後）
const BURST_IMMUNE = "BS43-071" // 選ばれし探索者アレックス（白・セット中効果を受けない）
const BURST_ON_DISCARD = "BS47-022" // 鬼刃デスエスパーダ（紫・相手によって破棄されたとき条件無視で発動）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(OBSIDIAN).name === "黒壬龍オブシディアン・ドラゴン" && getCard(OBSIDIAN).cost === 5, "OBSIDIAN確認")
    assert(getCard(RAKTA).name === "時空の破壊魔龍ラクタ・ヴィージャ" && getCard(RAKTA).cost === 4, "RAKTA確認")
    assert(getCard(KATAK).name === "カタックドラゴン" && getCard(KATAK).cost === 4, "KATAK確認")
    assert(getCard(ATALANTE).name === "アルゴの英雄獣アタランテー" && getCard(ATALANTE).cost === 7, "ATALANTE確認")
    assert(getCard(RED1).colors.includes("red") && getCard(RED1).cost === 1, "RED1確認")
    assert(getCard(WHITE6_IMMUNE).colors.includes("white") && getCard(WHITE6_IMMUNE).cost === 6, "WHITE6_IMMUNE確認")
    assert(getCard(WHITE6_HEAVY_GREEN).colors.includes("white") && getCard(WHITE6_HEAVY_GREEN).cost === 6, "WHITE6_HEAVY_GREEN確認")
    assert(getCard(BURST_DESTROY).name === "双光気弾", "BURST_DESTROY確認")
    assert(getCard(BURST_IMMUNE).name === "選ばれし探索者アレックス", "BURST_IMMUNE確認")
    assert(getCard(BURST_ON_DISCARD).name === "鬼刃デスエスパーダ", "BURST_ON_DISCARD確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 12
        s.players[pid].life = 5
        s.players[pid].hand = []
        s.players[pid].tegamoto = []
        s.players[pid].tegamotoFaceDown = []
        s.players[pid].trashCards = []
        s.players[pid].trashCores = 0
        s.players[pid].excludedCards = []
        s.players[pid].burst = null
        s.players[pid].deck = Array.from({ length: 20 }, () => RED1)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function setBurst(s: GameState, pid: PlayerId, cardId: string): void {
    placeBurst(s, pid, cardId)
}

function drain(s: GameState, prefer?: (options: string[], prompt: string, optional: boolean) => string | null | undefined): string[] {
    const prompts: string[] = []
    for (let i = 0; i < 40 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        prompts.push(pc.prompt)
        const options = pc.options ?? []
        const chosen = prefer ? prefer(options, pc.prompt, pc.optional === true) : options[0]
        if (chosen === null) {
            const err = handleAction(s, pc.pid, { type: "resolveChoice" })
            assert(err === null, `選択を断れる（${pc.prompt} / ${err}）`)
            continue
        }
        const option = chosen ?? options[0]
        const err = handleAction(s, pc.pid, {
            type: "resolveChoice",
            ...(option !== undefined ? { option } : {}),
            ...(pc.candidates.length > 0 ? { instanceId: pc.candidates[0] } : {}),
            ...(pc.cardIndices !== undefined && pc.cardIndices.length > 0 ? { cardIndex: pc.cardIndices[0] } : {}),
        })
        assert(err === null, `選択に答えられる（${pc.prompt} / ${err}）`)
    }
    assert(s.pendingChoice === null, "選択待ちが残らない")
    return prompts
}

// =========================================================================
// 1. BS49-RV003 黒壬龍オブシディアン・ドラゴン（e1・e2）
// =========================================================================
console.log("=== 1. BS49-RV003-e1: 召喚時にデッキ上2枚を裏向き手元→裏向き2枚につきコア1個をトラッシュ＋ターン1回 ===")
{
    const s = game("p2160-rv003-e1")
    s.players.p1.hand = [OBSIDIAN, OBSIDIAN]
    s.players.p1.tegamotoFaceDown = [RED1, RED1]
    const opp = put(s, "p2", RED1, 4)

    const err1 = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err1 === null, `1体目召喚できる（${err1}）`)
    assert(s.players.p1.tegamotoFaceDown.length === 4, `裏向き手元が4枚になった（実際 ${s.players.p1.tegamotoFaceDown.length}）`)
    assert(opp.cores === 2 && s.players.p2.trashCores === 2, `裏向き4枚でコア2個をトラッシュへ（残=${opp.cores}, trash=${s.players.p2.trashCores}）`)

    // 同名ターン1回：2体目は発揮しない
    const err2 = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err2 === null, `2体目召喚できる（${err2}）`)
    assert(s.players.p1.tegamotoFaceDown.length === 4, "ターン1回制限で2体目は裏向き手元を増やさない")
    assert(opp.cores === 2, "ターン1回制限で2体目はコア除去しない")
}

console.log("=== 2. BS49-RV003-e1: 任意を断る／デッキ1枚以下は不発 ===")
{
    // 任意を断る
    const s = game("p2160-rv003-e1-decline", true)
    s.players.p1.hand = [OBSIDIAN]
    const opp = put(s, "p2", RED1, 3)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `召喚できる（${err}）`)
    drain(s, () => null)
    assert(s.players.p1.tegamotoFaceDown.length === 0, "断ったら裏向き手元に置かない")
    assert(opp.cores === 3, "断ったらコア除去しない")

    // デッキ1枚以下：2枚置けないのでコア除去は不発
    const s2 = game("p2160-rv003-e1-shortdeck")
    s2.players.p1.hand = [OBSIDIAN]
    s2.players.p1.deck = [RED1]
    s2.players.p1.tegamotoFaceDown = [RED1, RED1]
    const opp2 = put(s2, "p2", RED1, 3)
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(err2 === null, `召喚できる（${err2}）`)
    assert(s2.players.p1.tegamotoFaceDown.length === 3, "デッキの1枚だけは裏向き手元へ")
    assert(opp2.cores === 3, "2枚置けなかったのでコア除去は不発")
}

console.log("=== 3. BS49-RV003-e2: Lv2アタック時に手札1枚裏向き手元→バトル中コスト6＋紫シンボル+1（Lv1・断り・手札0） ===")
{
    const s = game("p2160-rv003-e2")
    s.phase = "attack"
    const ob = put(s, "p1", OBSIDIAN, 3) // Lv2
    s.players.p1.hand = [RED1]
    const err = handleAction(s, "p1", { type: "attack", instanceId: ob.instanceId })
    assert(err === null, `アタックできる（${err}）`)
    assert(s.players.p1.hand.length === 0 && s.players.p1.tegamotoFaceDown.length === 1, "手札1枚を裏向き手元に置いた")
    assert(instCostWithoutBraves(ob) === 6, `バトル中コストが6になった（実際 ${instCostWithoutBraves(ob)}）`)
    const syms = instanceSymbolColors(ob)
    assert(syms.filter((c) => c === "purple").length === 2, `紫シンボルが1つ追加された（実際 ${syms.join(",")}）`)

    // Lv1では不発
    const sLv1 = game("p2160-rv003-e2-lv1")
    sLv1.phase = "attack"
    const ob1 = put(sLv1, "p1", OBSIDIAN, 1)
    sLv1.players.p1.hand = [RED1]
    handleAction(sLv1, "p1", { type: "attack", instanceId: ob1.instanceId })
    assert(sLv1.players.p1.hand.length === 1 && sLv1.players.p1.tegamotoFaceDown.length === 0, "Lv1ではアタック時効果は発揮しない")

    // 対話で断る
    const sDec = game("p2160-rv003-e2-dec", true)
    sDec.phase = "attack"
    const obD = put(sDec, "p1", OBSIDIAN, 3)
    sDec.players.p1.hand = [RED1]
    handleAction(sDec, "p1", { type: "attack", instanceId: obD.instanceId })
    drain(sDec, () => null)
    assert(sDec.players.p1.hand.length === 1 && sDec.players.p1.tegamotoFaceDown.length === 0, "断ったら手札を置かない")
    assert(instanceSymbolColors(obD).filter((c) => c === "purple").length === 1, "断ったらシンボル追加なし")
}

// =========================================================================
// 2. BS49-X02 時空の破壊魔龍ラクタ・ヴィージャ（e1・e2・e3）
// =========================================================================
console.log("=== 4. BS49-X02-e1: フィールド/トラッシュ/手元から手札/デッキに戻らない ===")
{
    const s = game("p2160-x02-e1")
    const rakta = put(s, "p1", RAKTA, 1)
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === rakta.instanceId), "フィールドから手札に戻らない")

    s.players.p1.trashCards = [RAKTA]
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "hand", count: 1 })
    assert(s.players.p1.trashCards.includes(RAKTA) && !s.players.p1.hand.includes(RAKTA), "トラッシュから手札に戻らない")

    s.players.p1.tegamoto = [RAKTA]
    resolveAction(s, "p1", null, { type: "moveCards", from: "tegamoto", dest: "deckBottom", count: 1 })
    assert(s.players.p1.tegamoto.includes(RAKTA), "表向き手元からデッキに戻らない")
}

console.log("=== 5. BS49-X02-e2: 相手アタックステップのフラッシュで裏向き手元から召喚→バトル終了＋裏向き5枚以上で破壊 ===")
{
    const s = game("p2160-x02-e2-fd", true)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppAtk = put(s, "p2", RED1, 2)
    s.players.p1.tegamotoFaceDown = [RAKTA, RED1, RED1, RED1, RED1] // 召喚すると残り4枚＋手札1枚置いて計5枚
    s.players.p1.hand = [RED1]

    const errAtk = handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    assert(errAtk === null && s.battle !== null, `相手がアタック（${errAtk}）`)
    assert(s.isFlashTiming === true, "防御側フラッシュタイミング")

    const errSum = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamotoFaceDown: true, mode: { kind: "flashSummon", effectId: "BS49-X02-e2" } })
    assert(errSum === null, `裏向き手元からフラッシュ召喚できる（${errSum}）`)
    drain(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RAKTA), "ラクタ・ヴィージャが召喚された")
    assert(s.players.p1.tegamotoFaceDown.length === 5, `裏向き手元が5枚になった（実際 ${s.players.p1.tegamotoFaceDown.length}）`)
    assert(s.battle === null, "バトルがただちに終了した")
    assert(s.players.p2.field.spirits.length === 0, "裏向き5枚以上なので相手スピリット1体を破壊した")
}

console.log("=== 6. BS49-X02-e2: 手札から召喚（裏向き4枚以下は破壊なし）／Q7853 ほか手札0枚は召喚不可／メイン・自ターン不可 ===")
{
    // 手札から召喚、裏向き計1枚（5枚未満）→バトル終了のみ・破壊なし
    const s = game("p2160-x02-e2-hand")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppAtk = put(s, "p2", RED1, 2)
    s.players.p1.hand = [RAKTA, RED1]
    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS49-X02-e2" } })
    assert(err === null, `手札からフラッシュ召喚できる（${err}）`)
    assert(s.players.p1.tegamotoFaceDown.length === 1, "手札1枚を裏向き手元に置いた")
    assert(s.battle === null, "バトルが終了した")
    assert(s.players.p2.field.spirits.length === 1, "裏向き5枚未満なので相手スピリットは破壊されない")

    // Q7853: 手札にラクタ自身だけ（ほかに手札が無い）→召喚不可
    const sNoHand = game("p2160-x02-e2-q7853-hand")
    sNoHand.turnPlayer = "p2"
    sNoHand.phase = "attack"
    const oppAtk2 = put(sNoHand, "p2", RED1, 2)
    sNoHand.players.p1.hand = [RAKTA]
    handleAction(sNoHand, "p2", { type: "attack", instanceId: oppAtk2.instanceId })
    const errNoHand = handleAction(sNoHand, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS49-X02-e2" } })
    assert(errNoHand !== null, "ほかに手札が無いので手札から召喚できない（Q7853）")

    // Q7853: 裏向き手元から召喚時に手札0枚→召喚不可
    const sNoHandFd = game("p2160-x02-e2-q7853-fd")
    sNoHandFd.turnPlayer = "p2"
    sNoHandFd.phase = "attack"
    const oppAtk3 = put(sNoHandFd, "p2", RED1, 2)
    sNoHandFd.players.p1.tegamotoFaceDown = [RAKTA]
    sNoHandFd.players.p1.hand = []
    handleAction(sNoHandFd, "p2", { type: "attack", instanceId: oppAtk3.instanceId })
    const errNoHandFd = handleAction(sNoHandFd, "p1", { type: "summon", handIndex: 0, fromTegamotoFaceDown: true, mode: { kind: "flashSummon", effectId: "BS49-X02-e2" } })
    assert(errNoHandFd !== null, "手札0枚なので裏向き手元からも召喚できない（Q7853）")

    // 自分のアタックステップではフラッシュ召喚不可
    const sOwn = game("p2160-x02-e2-own")
    sOwn.turnPlayer = "p1"
    sOwn.phase = "attack"
    const ownAtk = put(sOwn, "p1", RED1, 2)
    sOwn.players.p1.tegamotoFaceDown = [RAKTA]
    sOwn.players.p1.hand = [RED1]
    handleAction(sOwn, "p1", { type: "attack", instanceId: ownAtk.instanceId })
    handleAction(sOwn, "p2", { type: "pass" })
    const errOwn = handleAction(sOwn, "p1", { type: "summon", handIndex: 0, fromTegamotoFaceDown: true, mode: { kind: "flashSummon", effectId: "BS49-X02-e2" } })
    assert(errOwn !== null, "自分のアタックステップではフラッシュ召喚できない")
}

console.log("=== 7. BS49-X02-e3: Lv2アタック時に相手フィールドのコア2個を相手トラッシュ（Lv1は不発） ===")
{
    const s = game("p2160-x02-e3")
    s.phase = "attack"
    const rakta = put(s, "p1", RAKTA, 3) // Lv2
    const o1 = put(s, "p2", RED1, 2)
    const o2 = put(s, "p2", RED1, 2)
    const err = handleAction(s, "p1", { type: "attack", instanceId: rakta.instanceId })
    assert(err === null, `アタックできる（${err}）`)
    assert(s.players.p2.trashCores === 2 && o1.cores + o2.cores === 2, `相手フィールドからコア2個をトラッシュへ（trash=${s.players.p2.trashCores}）`)

    // Lv1では不発
    const s1 = game("p2160-x02-e3-lv1")
    s1.phase = "attack"
    const r1 = put(s1, "p1", RAKTA, 1)
    put(s1, "p2", RED1, 2)
    handleAction(s1, "p1", { type: "attack", instanceId: r1.instanceId })
    assert(s1.players.p2.trashCores === 0, "Lv1ではコア除去しない")
}

// =========================================================================
// 3. BS49-019 カタックドラゴン（e1・e2）
// =========================================================================
console.log("=== 8. BS49-019-e1: 死竜アタック時に手札2枚まで裏向き手元→1ドロー（重複しない・非死竜不発・断り） ===")
{
    const s = game("p2160-019-e1")
    s.phase = "attack"
    const k1 = put(s, "p1", KATAK, 1)
    put(s, "p1", KATAK, 1) // 2体並べて重複しないことを確認
    s.players.p1.hand = [RED1, RED1, RED1]
    const deckBefore = s.players.p1.deck.length

    handleAction(s, "p1", { type: "attack", instanceId: k1.instanceId })
    assert(s.players.p1.tegamotoFaceDown.length === 2, `重複しないので1回分（2枚）だけ裏向き手元へ（実際 ${s.players.p1.tegamotoFaceDown.length}）`)
    assert(s.players.p1.deck.length === deckBefore - 1, `1枚だけドロー（減=${deckBefore - s.players.p1.deck.length}）`)

    // 非「死竜」のアタックでは不発
    const sNon = game("p2160-019-e1-non")
    sNon.phase = "attack"
    put(sNon, "p1", KATAK, 1)
    const red = put(sNon, "p1", RED1, 1)
    sNon.players.p1.hand = [RED1, RED1]
    handleAction(sNon, "p1", { type: "attack", instanceId: red.instanceId })
    assert(sNon.players.p1.tegamotoFaceDown.length === 0, "死竜以外のアタックでは不発")

    // 対話で断る→置かずドローもしない
    const sDec = game("p2160-019-e1-dec", true)
    sDec.phase = "attack"
    const kD = put(sDec, "p1", KATAK, 1)
    sDec.players.p1.hand = [RED1, RED1]
    const deckDec = sDec.players.p1.deck.length
    handleAction(sDec, "p1", { type: "attack", instanceId: kD.instanceId })
    drain(sDec, () => null)
    assert(sDec.players.p1.tegamotoFaceDown.length === 0 && sDec.players.p1.deck.length === deckDec, "断ったら置かずドローしない")
}

console.log("=== 9. BS49-019-e2: 相手バースト発動時、裏向き手元2枚除外で破棄（対話・非対話・断り・Lv1・枚数不足） ===")
{
    function destroyOppSpirit(s: GameState): void {
        s.players.p1.hand.push(BURNING)
        const idx = s.players.p1.hand.length - 1
        const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
        assert(err === null, `破壊マジックを使用できる（${err}）`)
    }

    // 非対話で破棄
    const s = game("p2160-019-e2")
    put(s, "p1", KATAK, 3) // Lv2
    s.players.p1.tegamotoFaceDown = [RED1, RED1, RED1]
    put(s, "p2", RED1, 1)
    setBurst(s, "p2", BURST_DESTROY)
    destroyOppSpirit(s)
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(BURST_DESTROY), "相手バーストを破棄した")
    assert(s.players.p1.tegamotoFaceDown.length === 1 && s.players.p1.excludedCards.length === 2, "裏向き手元2枚を除外した")
    assert((s.declaredBursts ?? []).length === 0, "バーストは発揮されない")

    // 対話で2枚選んで破棄
    const sInt = game("p2160-019-e2-int", true)
    put(sInt, "p1", KATAK, 3)
    sInt.players.p1.tegamotoFaceDown = [RED1, OBSIDIAN, RAKTA]
    put(sInt, "p2", RED1, 1)
    setBurst(sInt, "p2", BURST_DESTROY)
    destroyOppSpirit(sInt)
    drain(sInt, (opts, prompt) => {
        if (prompt.includes("発動しますか")) return opts.find((o) => o === "はい" || o.includes("発動する")) ?? opts[0]
        return opts.find((o) => !o.includes("使わない") && !o.includes("やめる"))
    })
    assert(sInt.players.p2.burst === null && sInt.players.p2.trashCards.includes(BURST_DESTROY), "対話で相手バーストを破棄した")
    assert(sInt.players.p1.excludedCards.length === 2 && sInt.players.p1.tegamotoFaceDown.length === 1, "対話で裏向き手元2枚を除外した")

    // 対話で「使わない」を選ぶ→バーストは普通に発動
    const sSkip = game("p2160-019-e2-skip", true)
    put(sSkip, "p1", KATAK, 3)
    sSkip.players.p1.tegamotoFaceDown = [RED1, RED1]
    put(sSkip, "p2", RED1, 1)
    setBurst(sSkip, "p2", BURST_DESTROY)
    destroyOppSpirit(sSkip)
    drain(sSkip, (opts, prompt) => {
        if (prompt.includes("発動しますか")) return opts.find((o) => o === "はい" || o.includes("発動する")) ?? opts[0]
        return null
    })
    assert(sSkip.players.p1.excludedCards.length === 0 && sSkip.players.p1.tegamotoFaceDown.length === 2, "使わないを選んだら裏向き手元は減らない")

    // Lv1または裏向き手元1枚以下では不発
    const sShort = game("p2160-019-e2-short")
    put(sShort, "p1", KATAK, 3)
    sShort.players.p1.tegamotoFaceDown = [RED1] // 1枚しか無い
    put(sShort, "p2", RED1, 1)
    setBurst(sShort, "p2", BURST_DESTROY)
    destroyOppSpirit(sShort)
    assert(sShort.players.p1.excludedCards.length === 0 && sShort.players.p1.tegamotoFaceDown.length === 1, "裏向き手元1枚では支払えない")
}

console.log("=== 10. BS49-019-e2: 耐性持ちバーストは支払い不可（Q7779）／破棄時バーストのトラッシュ発動には再支払い不可（Q7778・Q7780） ===")
{
    // Q7779: セット中耐性あり（アレックス）→支払いもできず裏向き手元は減らない
    const sImm = game("p2160-019-e2-q7779")
    put(sImm, "p1", KATAK, 3)
    sImm.players.p1.tegamotoFaceDown = [RED1, RED1]
    setBurst(sImm, "p2", BURST_IMMUNE)
    resolveAction(sImm, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(sImm.players.p1.excludedCards.length === 0 && sImm.players.p1.tegamotoFaceDown.length === 2, "耐性持ちバーストには支払えない（Q7779）")

    // Q7780 + Q7778: 破棄時バースト（デスエスパーダ）を破棄→トラッシュから発動し、そのトラッシュ発動には再度支払えない
    const sDisc = game("p2160-019-e2-q7780")
    put(sDisc, "p1", KATAK, 3)
    sDisc.players.p1.tegamotoFaceDown = [RED1, RED1, RED1, RED1] // 4枚あってもトラッシュ発動には使えない
    put(sDisc, "p2", RED1, 1)
    setBurst(sDisc, "p2", BURST_ON_DISCARD)
    sDisc.players.p1.hand.push(BURNING)
    handleAction(sDisc, "p1", { type: "castMagic", handIndex: sDisc.players.p1.hand.length - 1, timing: "flash" })
    assert(sDisc.players.p1.excludedCards.length === 2 && sDisc.players.p1.tegamotoFaceDown.length === 2, "最初のセット発動破棄の2枚だけ支払い、トラッシュ発動には支払えない（Q7778）")
    assert(sDisc.players.p2.field.spirits.some((x) => x.cardId === BURST_ON_DISCARD), "破棄時バーストがトラッシュから発動して召喚された（Q7780）")
}

// =========================================================================
// 4. BS49-037 アルゴの英雄獣アタランテー（e1・e2・e3a・e3b）
// =========================================================================
console.log("=== 11. BS49-037-e1: 手札にある間は相手の効果を受けない ===")
{
    const s = game("p2160-037-e1")
    s.players.p1.hand = [ATALANTE]
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(s.players.p1.hand.includes(ATALANTE), "相手の手札破棄を受けない")

    resolveAction(s, "p1", null, { type: "discard", from: "hand", side: "own", count: 1 })
    assert(!s.players.p1.hand.includes(ATALANTE) && s.players.p1.trashCards.includes(ATALANTE), "自分の効果では破棄される")
}

console.log("=== 12. BS49-037-e2: 本来のコスト6/7/8を耐性貫通で手元に置いて回復（重装甲は防ぐ・範囲外/断りは不発） ===")
{
    // 無名耐性あり（コスト6）を貫通して手元に置き回復
    const s = game("p2160-037-e2-pierce")
    s.phase = "attack"
    const ata = put(s, "p1", ATALANTE, 1) // Lv1
    put(s, "p2", WHITE6_IMMUNE, 1)
    handleAction(s, "p1", { type: "attack", instanceId: ata.instanceId })
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.tegamoto.includes(WHITE6_IMMUNE), "無名耐性を貫通して相手の手元に置いた")
    assert(!ata.isRested, "手元に置いたので回復した")

    // 緑の【重装甲】持ち（コスト6）には防がれ回復しない
    const sHeavy = game("p2160-037-e2-heavy")
    sHeavy.phase = "attack"
    const ataH = put(sHeavy, "p1", ATALANTE, 1)
    put(sHeavy, "p2", WHITE6_HEAVY_GREEN, 1)
    handleAction(sHeavy, "p1", { type: "attack", instanceId: ataH.instanceId })
    assert(sHeavy.players.p2.field.spirits.length === 1 && sHeavy.players.p2.tegamoto.length === 0, "【重装甲：緑】には防がれる")
    assert(ataH.isRested, "手元に置けなかったので回復しない")

    // 本来のコスト5以下しか無いときは不発
    const sCost = game("p2160-037-e2-cost")
    sCost.phase = "attack"
    const ataC = put(sCost, "p1", ATALANTE, 1)
    put(sCost, "p2", OBSIDIAN, 1) // コスト5
    put(sCost, "p2", RED1, 1) // コスト1
    handleAction(sCost, "p1", { type: "attack", instanceId: ataC.instanceId })
    assert(sCost.players.p2.field.spirits.length === 2 && ataC.isRested, "本来のコスト6/7/8以外は選べず回復しない")

    // 対話で断る
    const sDec = game("p2160-037-e2-dec", true)
    sDec.phase = "attack"
    const ataD = put(sDec, "p1", ATALANTE, 1)
    put(sDec, "p2", WHITE6_IMMUNE, 1)
    handleAction(sDec, "p1", { type: "attack", instanceId: ataD.instanceId })
    drain(sDec, () => null)
    assert(sDec.players.p2.field.spirits.length === 1 && ataD.isRested, "断ったら手元に置かず回復しない")
}

console.log("=== 13. BS49-037-e3a & e3b: Lv2アタック時に相手バースト封じ＋相手手元の赤/白/裏向き1枚除外（裏向きは名前を出さない） ===")
{
    // e3a: Lv2バトル中は相手バースト発動不可
    const sLock = game("p2160-037-e3a")
    sLock.phase = "attack"
    const ataL = put(sLock, "p1", ATALANTE, 3) // Lv2
    put(sLock, "p2", RED1, 1)
    setBurst(sLock, "p2", BURST_DESTROY)
    handleAction(sLock, "p1", { type: "attack", instanceId: ataL.instanceId })
    resolveAction(sLock, "p1", null, { type: "sequence", actions: [{ type: "destroy", count: 1 }, { type: "settleDerived" }] })
    assert(sLock.players.p2.burst === BURST_DESTROY && (sLock.declaredBursts ?? []).length === 0, "Lv2バトル中は相手のバーストが発動できない")

    // e3b: 対話で裏向きカードの中身（cardId・カード名）が出ず「裏向きのカード」とだけ出ること＋実際に除外できること
    const sFd = game("p2160-037-e3b-fd", true)
    sFd.phase = "attack"
    const ataF = put(sFd, "p1", ATALANTE, 3) // Lv2
    sFd.players.p2.tegamoto = [RED1, OBSIDIAN] // 赤（対象）・紫（対象外）
    sFd.players.p2.tegamotoFaceDown = [WHITE6_IMMUNE] // 裏向き（中身を隠す。発生源と別のカードにする）
    handleAction(sFd, "p1", { type: "attack", instanceId: ataF.instanceId })

    let sawExcludePick = false
    for (let i = 0; i < 20 && sFd.pendingChoice; i++) {
        const pc = sFd.pendingChoice
        const opts = pc.options ?? []
        if (opts.some((o) => o.includes("裏向きのカード"))) {
            sawExcludePick = true
            // 裏向きのカードの中身（cardId・名前）が選択肢やoptionCards・actionに出ていないこと
            assert(opts.every((o) => !o.includes(WHITE6_IMMUNE) && !o.includes(getCard(WHITE6_IMMUNE).name)), "裏向きのカード名・cardIdが選択肢に出ない")
            assert(opts.every((o) => !o.includes("オブシディアン")), "対象外の色（紫）は選択肢に出ない")
            assert(opts.some((o) => o.includes("ロクケラトプス")), "対象の赤カードは選択肢に出る")
            const fdIdx = opts.findIndex((o) => o.includes("裏向きのカード"))
            assert(pc.optionCards === undefined || pc.optionCards[fdIdx] === null, "裏向き選択肢のoptionCardsはnull")
            assert(!JSON.stringify(pc.action).includes(WHITE6_IMMUNE), "pendingChoice.actionに裏向きcardIdが漏れない")
            const err = handleAction(sFd, pc.pid, { type: "resolveChoice", option: opts[fdIdx]! })
            assert(err === null, `裏向きのカードを選んで除外できる（${err}）`)
        } else {
            const pick = opts.find((o) => o === "はい" || o.includes("使う") || o.includes("発動する")) ?? opts[0]
            const err = handleAction(sFd, pc.pid, { type: "resolveChoice", ...(pick !== undefined ? { option: pick } : {}) })
            assert(err === null, `選択進行（${err}）`)
        }
    }
    assert(sawExcludePick, "裏向きのカードを含む除外選択が提示された")
    assert(sFd.players.p2.tegamotoFaceDown.length === 0 && sFd.players.p2.excludedCards.includes(WHITE6_IMMUNE), "選んだ裏向きカードがゲームから除外された")

    // 条件に合わない色（紫・緑の表向き）しか無いときは不発
    const sNone = game("p2160-037-e3b-none")
    sNone.phase = "attack"
    const ataN = put(sNone, "p1", ATALANTE, 3)
    sNone.players.p2.tegamoto = [OBSIDIAN, ATALANTE]
    handleAction(sNone, "p1", { type: "attack", instanceId: ataN.instanceId })
    assert(sNone.players.p2.tegamoto.length === 2 && sNone.players.p2.excludedCards.length === 0, "赤/白/裏向きが無いときは除外されない")

    // 相手の手元の裏向きのカードが効果を受けないとき（BS49-018）は、裏向きは候補に出ない
    for (const guarded of [false, true]) {
        const s = game(`p2160-037-e3b-guard-${guarded}`)
        s.players.p2.tegamotoFaceDown = [ATALANTE]
        if (guarded) put(s, "p2", "BS49-018", 5)
        const e3b = getCard(ATALANTE).effects.find((e) => e.id === "BS49-037-e3b")!
        resolveAction(s, "p1", put(s, "p1", ATALANTE, 3), (e3b as Extract<typeof e3b, { kind: "triggered" }>).action)
        assert(s.players.p2.tegamotoFaceDown.length === (guarded ? 1 : 0), guarded ? "効果を受けない裏向きは除外されない" : "裏向きが除外される")
    }

    // 対話で断る
    const sDec = game("p2160-037-e3b-dec", true)
    sDec.phase = "attack"
    const ataD = put(sDec, "p1", ATALANTE, 3)
    sDec.players.p2.tegamoto = [WHITE6_IMMUNE]
    handleAction(sDec, "p1", { type: "attack", instanceId: ataD.instanceId })
    drain(sDec, () => null)
    assert(sDec.players.p2.tegamoto.length === 1 && sDec.players.p2.excludedCards.length === 0, "断ったら除外されない")
}

console.log("すべてのチェックに合格しました 🎉（part2160）")
