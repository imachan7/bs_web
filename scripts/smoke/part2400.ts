// smoke パート2400（#2633 PR① SD58 u03：SD58-002・006・007・008・009・015 と
// 部品 F5558-16【共鳴】/【共鳴砲】のラベル登録・オープン召喚の選択への組み込み。
// 設計は docs/design/SD5558_PLAN.md・SD5558_PARTS.md F5558-16、Q&A は SD58_QA.md Q17302〜Q17306・Q26681）
import {
    assert,
    createGame,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { cardHasFamily } from "../../shared/rules"

const C002 = "SD58-002" // ［スクールバンド］ラビィ・ダーリン「Ba」（黄・コスト3）
const C006 = "SD58-006" // ［スクールバンド］ネイ・ランテイル「Ba」（黄・コスト4）
const C007 = "SD58-007" // ［スクールバンド］ジャコミーナ・キット「Gt」（黄・コスト5）
const C008 = "SD58-008" // ［スクールバンド］リアス・ウロヴォルン「Ba」（黄・コスト5）
const C009 = "SD58-009" // ［スクールバンド］スピニア・スコール「Vo/Gt」（黄・コスト6）
const C015 = "SD58-015" // スパイラルスティック「Dr」（黄・コスト6・マジック・【タイプ：歌】）
const RIORU = "BSC33-026" // ［冬の装い］リオル・ティーダ（黄・コスト5）
const NEXUS = "BS02-084" // 祝福されし大聖堂（黄・コスト3・ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C002).name === "［スクールバンド］ラビィ・ダーリン「Ba」" && getCard(C002).cost === 3, "002はラビィ・ダーリン「Ba」")
    assert(getCard(C006).name === "［スクールバンド］ネイ・ランテイル「Ba」" && getCard(C006).cost === 4, "006はネイ・ランテイル「Ba」")
    assert(getCard(C007).name === "［スクールバンド］ジャコミーナ・キット「Gt」" && getCard(C007).cost === 5, "007はジャコミーナ・キット「Gt」")
    assert(getCard(C008).name === "［スクールバンド］リアス・ウロヴォルン「Ba」" && getCard(C008).cost === 5, "008はリアス・ウロヴォルン「Ba」")
    assert(getCard(C009).name === "［スクールバンド］スピニア・スコール「Vo/Gt」" && getCard(C009).cost === 6, "009はスピニア・スコール「Vo/Gt」")
    assert(getCard(C015).name === "スパイラルスティック「Dr」" && getCard(C015).type === "magic" && getCard(C015).typeTags?.includes("歌") === true, "015は【タイプ：歌】のマジック")
    assert(getCard(RIORU).name.includes("リオル・ティーダ"), "RIORUはリオル・ティーダを含む")
    assert(getCard(NEXUS).name === "祝福されし大聖堂" && getCard(NEXUS).type === "nexus", "NEXUSは祝福されし大聖堂")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, deckTop: string[] = []): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = [...deckTop, ...Array.from({ length: 40 }, () => VANILLA)]
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

// 選択待ちを答え切る。対象は targetId（無ければ先頭）、カードは先頭、
// 選択肢は optionLabel（無ければ先頭。置くコアの数は最小＝先頭）
function drain(s: GameState, label: string, opts: { targetId?: string; optionLabel?: string } = {}): void {
    for (let i = 0; i < 20 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") {
            const id = opts.targetId !== undefined && pc.candidates.includes(opts.targetId) ? opts.targetId : pc.candidates[0]!
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: id }) === null, `${label}: 対象を選ぶ`)
        } else if (pc.kind === "card") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) === null, `${label}: カードを選ぶ`)
        } else if (pc.kind === "option") {
            const option = opts.optionLabel !== undefined && pc.options!.includes(opts.optionLabel) ? opts.optionLabel : pc.options![0]!
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option }) === null, `${label}: 「${option}」を選ぶ`)
        } else {
            assert(false, `${label}: 想定外の選択待ち ${pc.kind}`)
            return
        }
    }
    assert(s.pendingChoice === null, `${label}: 選択待ちが残らない`)
}

function activate(s: GameState, label: string): void {
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options!.includes("発動する"), `${label}: 発動確認が出る`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, `${label}: 発動を承認`)
}

console.log("=== 1. 002-2 通常召喚では自身にコア1個だけ（追加分は置かれない） ===")
{
    const s = game("2400-002-normal")
    const me = putOnField(s, "p1", C002, 1)
    fireSummonTrigger(s, "p1", me)
    drain(s, "1")
    assert(me.cores === 2, "1: 自身のコアは1→2")
}

console.log("=== 2. 007-3【共鳴】で002を召喚し、002-2の追加分も置かれる（Q17304） ===")
{
    const s = game("2400-007-kyomei-002", [C002])
    const me = putOnField(s, "p1", C007, 1) // Lv1でも【共鳴】を持つ
    fireTrigger(s, "p1", me, "onAttack")
    activate(s, "2")
    drain(s, "2", { targetId: me.instanceId }) // 追加分はアタッカー（スクールバンド）へ
    const summoned = s.players.p1.field.spirits.find((i) => i.cardId === C002)
    assert(summoned !== undefined, "2: 「Ba」を含む002が召喚された")
    assert(summoned!.summonedBy === "kyomei", "2: 召喚経路は kyomei")
    assert(summoned!.isRested === false, "2: 回復状態で召喚された")
    assert(summoned!.cores === 2, "2: 維持1＋自身への1で2個")
    assert(me.cores === 2, "2: 追加分がスクールバンドのスピリットに置かれた")
    assert(!s.players.p1.trashCards.includes(C002), "2: 破棄されていない")
}

console.log("=== 3. 002-3【共鳴】名前が合わないカードは破棄、オープン自体も断れる ===")
{
    const s = game("2400-002-kyomei-miss", [VANILLA])
    const me = putOnField(s, "p1", C002, 3) // Lv2
    fireTrigger(s, "p1", me, "onAttack")
    activate(s, "3")
    drain(s, "3")
    assert(s.players.p1.trashCards.includes(VANILLA), "3: 名前が合わないカードは破棄された")
    assert(s.players.p1.field.spirits.length === 1, "3: 召喚されていない")

    const s2 = game("2400-002-kyomei-decline", [C006])
    const me2 = putOnField(s2, "p1", C002, 3)
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(s2.pendingChoice?.kind === "option", "3: 発動確認が出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "3: オープンを断る")
    assert(s2.players.p1.deck[0] === C006 && s2.players.p1.trashCards.length === 0, "3: 断ればデッキはそのまま")
}

console.log("=== 4. 006-2 トラッシュ回収（スクールバンド／【歌】マジック）と候補なし ===")
{
    const s = game("2400-006-recover")
    s.players.p1.trashCards = [C015, VANILLA]
    const me = putOnField(s, "p1", C006, 1)
    fireSummonTrigger(s, "p1", me)
    // 候補は【歌】マジックの015だけ（VANILLAは候補に出ない）ので、選ばずに回収まで進む
    assert(s.pendingChoice === null, "4: 候補が1枚だけなので選択待ちにならない")
    drain(s, "4")
    assert(s.players.p1.hand.includes(C015), "4: 【歌】マジックが手札に戻った")

    const s2 = game("2400-006-recover-none")
    s2.players.p1.trashCards = [VANILLA]
    const me2 = putOnField(s2, "p1", C006, 1)
    fireSummonTrigger(s2, "p1", me2)
    drain(s2, "4b")
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.trashCards.includes(VANILLA), "4b: 候補が無ければ何も起きない")
}

console.log("=== 5. 006-3【共鳴：Gt/Key】で007を召喚（007-2の戻しも解決する） ===")
{
    const s = game("2400-006-kyomei", [C007])
    const me = putOnField(s, "p1", C006, 2) // Lv2
    const opp = putOnField(s, "p2", VANILLA, 1) // コスト1（4以下）
    fireTrigger(s, "p1", me, "onAttack")
    activate(s, "5")
    drain(s, "5", { targetId: opp.instanceId })
    assert(s.players.p1.field.spirits.some((i) => i.cardId === C007), "5: 「Gt」を含む007が召喚された")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === opp.instanceId), "5: 相手スピリットは場を離れた")
    assert(s.players.p2.deck[0] === VANILLA, "5: デッキの上に戻った")
}

console.log("=== 6. 007-2 コスト5以上は戻せない ===")
{
    const s = game("2400-007-return-miss")
    const me = putOnField(s, "p1", C007, 1)
    const opp = putOnField(s, "p2", C007, 1) // コスト5
    fireSummonTrigger(s, "p1", me)
    drain(s, "6")
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === opp.instanceId), "6: コスト5は戻らない")
}

console.log("=== 7. 008-2 ドロー1枚／リオル・ティーダがいれば3枚 ===")
{
    const s = game("2400-008-draw1")
    const me = putOnField(s, "p1", C008, 1)
    fireSummonTrigger(s, "p1", me)
    drain(s, "7")
    assert(s.players.p1.hand.length === 1, "7: 1枚ドロー")

    const s2 = game("2400-008-draw3")
    putOnField(s2, "p1", RIORU, 1)
    const me2 = putOnField(s2, "p1", C008, 1)
    fireSummonTrigger(s2, "p1", me2)
    drain(s2, "7b")
    assert(s2.players.p1.hand.length === 3, "7b: かわりに3枚ドロー")
}

console.log("=== 8. 008-3【共鳴：Gt/Ba/Dr】で006を召喚 ===")
{
    const s = game("2400-008-kyomei", [C006])
    const me = putOnField(s, "p1", C008, 2) // Lv2
    fireTrigger(s, "p1", me, "onAttack")
    activate(s, "8")
    drain(s, "8")
    const summoned = s.players.p1.field.spirits.find((i) => i.cardId === C006)
    assert(summoned !== undefined && summoned.summonedBy === "kyomei", "8: 「Ba」を含む006が【共鳴】で召喚された")
}

console.log("=== 9. 009-2【共鳴：Vo/Ba/Dr】で006を召喚、009-3 戻し＋「Ba」がいれば回復（ターン1回） ===")
{
    const s = game("2400-009", [C006])
    const me = putOnField(s, "p1", C009, 2) // Lv2
    me.isRested = true
    const opp = putOnField(s, "p2", VANILLA, 1) // コスト1（009のコスト6以下）
    fireTrigger(s, "p1", me, "onAttack")
    // 誘発が2つ（【共鳴】と戻し＋回復）あるので、発動確認と選択を答え切る
    drain(s, "9", { targetId: opp.instanceId, optionLabel: "発動する" })
    assert(s.players.p1.field.spirits.some((i) => i.cardId === C006), "9: 「Ba」を含む006が召喚された")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "9: 相手スピリットはデッキの下に戻った")
    assert(me.isRested !== true, "9: 「Ba」がいるので回復した")
    // 同じターンの2回目は回復しない
    me.isRested = true
    fireTrigger(s, "p1", me, "onAttack")
    drain(s, "9b", { optionLabel: "発動する" })
    assert(me.isRested === true, "9b: ターンに1回なので2回目は回復しない")
}

console.log("=== 10. 009-3「Ba」がいなければ回復しない ===")
{
    const s = game("2400-009-no-ba", [VANILLA])
    const me = putOnField(s, "p1", C009, 2)
    me.isRested = true
    putOnField(s, "p2", VANILLA, 1)
    fireTrigger(s, "p1", me, "onAttack")
    drain(s, "10", { optionLabel: "発動する" })
    assert(me.isRested === true, "10: 「Ba」がいないので回復しない")
    assert(s.players.p1.trashCards.includes(VANILLA), "10: 【共鳴】で開いた名前の合わないカードは破棄")
}

console.log("=== 11. 015-2 自分の【共鳴】でオープンされたら手札に加えられる／断れば破棄 ===")
{
    const s = game("2400-015-kyomei-hand", [C015])
    const me = putOnField(s, "p1", C002, 3) // Lv2【共鳴：Ba/Dr】。015は「Dr」を含むがマジックなので召喚/配置はできない
    fireTrigger(s, "p1", me, "onAttack")
    activate(s, "11")
    assert(
        s.pendingChoice?.kind === "option" && s.pendingChoice.options!.includes("スパイラルスティック「Dr」を手札に加える"),
        "11: 手札に加える選択肢が出る",
    )
    drain(s, "11", { optionLabel: "スパイラルスティック「Dr」を手札に加える" })
    assert(s.players.p1.hand.includes(C015), "11: 手札に加わった")
    assert(!s.players.p1.trashCards.includes(C015), "11: 破棄されていない")

    const s2 = game("2400-015-kyomei-decline", [C015])
    const me2 = putOnField(s2, "p1", C002, 3)
    fireTrigger(s2, "p1", me2, "onAttack")
    activate(s2, "11b")
    assert(s2.pendingChoice?.kind === "option", "11b: 選択肢が出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "11b: 加えるのを断る")
    drain(s2, "11b")
    assert(s2.players.p1.trashCards.includes(C015) && !s2.players.p1.hand.includes(C015), "11b: 断れば破棄される")
}

console.log("=== 12. 015-2【共鳴砲】の選択（合成場面：持ち主は u04 の SD58-011） ===")
// 【共鳴砲】を持つカードはこの単位に無いため、オープン召喚の選択そのものを
// resolveAction で起こして、015 の手札回収とネクサス配置の選択肢が同じ場面に出ることを確かめる
{
    const s = game("2400-015-kyomeihou", [C015, NEXUS])
    const me = putOnField(s, "p1", C009, 2)
    resolveAction(s, "p1", me, {
        type: "sequence",
        keepScope: true,
        actions: [
            { type: "revealOpen", keyword: "kyomeihou", count: 2 },
            {
                type: "moveCards",
                from: "revealed",
                count: 1,
                dest: "summonOrPlace",
                pay: "free",
                optional: true,
                summonedBy: "kyomeihou",
                pick: { nameIncludes: ["Dr", "大聖堂"] },
            },
            { type: "moveCards", from: "revealed", count: "all", dest: "trash", keyword: "kyomeihou" },
        ],
    })
    assert(s.pendingChoice?.kind === "option", "12: 選択肢が出る")
    const options = s.pendingChoice!.options!
    assert(options.includes("スパイラルスティック「Dr」を手札に加える"), "12: 015の手札回収が選択肢にある")
    assert(options.includes("祝福されし大聖堂を配置する"), "12: ネクサスは「配置する」の選択肢になる")
    drain(s, "12", { optionLabel: "祝福されし大聖堂を配置する" })
    assert(s.players.p1.field.nexuses.some((i) => i.cardId === NEXUS), "12: ネクサスが配置された")
    assert(s.players.p1.trashCards.includes(C015), "12: 残った015は破棄された")

    const s2 = game("2400-015-kyomeihou-hand", [C015, NEXUS])
    const me2 = putOnField(s2, "p1", C009, 2)
    resolveAction(s2, "p1", me2, {
        type: "sequence",
        keepScope: true,
        actions: [
            { type: "revealOpen", keyword: "kyomeihou", count: 2 },
            {
                type: "moveCards",
                from: "revealed",
                count: 1,
                dest: "summonOrPlace",
                pay: "free",
                optional: true,
                summonedBy: "kyomeihou",
                pick: { nameIncludes: ["Dr", "大聖堂"] },
            },
            { type: "moveCards", from: "revealed", count: "all", dest: "trash", keyword: "kyomeihou" },
        ],
    })
    drain(s2, "12b", { optionLabel: "スパイラルスティック「Dr」を手札に加える" })
    assert(s2.players.p1.hand.includes(C015), "12b: 【共鳴砲】でも手札に加えられる")
    assert(s2.players.p1.trashCards.includes(NEXUS), "12b: 残ったネクサスは破棄された")
}

console.log("=== 13. 015-1 系統：「詩姫」を持つ／015-4 フラッシュで2体戻してフィールドに置ける（Q26681） ===")
{
    const s = game("2400-015-flash")
    assert(cardHasFamily(s, "p1", getCard(C015), "詩姫"), "13: 手札でも系統：「詩姫」を持つ")
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.hand = [C015]
    const opp1 = putOnField(s, "p2", VANILLA, 1)
    const opp2 = putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1) // 候補3体から2体を選ぶ
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "13: フラッシュで使う")
    drain(s, "13")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === opp1.instanceId), "13: 相手スピリット1体目が戻った")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === opp2.instanceId), "13: 相手スピリット2体目が戻った")
    assert(s.players.p2.hand.filter((id) => id === VANILLA).length === 2, "13: 2体とも手札に戻った")
    assert(s.players.p2.field.spirits.length === 1, "13: 選ばなかった1体は場に残る")
    assert(s.players.p1.field.magics.some((m) => m.cardId === C015), "13: フィールドに置かれた")
    assert(!s.players.p1.trashCards.includes(C015), "13: トラッシュには無い")
}

console.log("すべてのチェックに合格しました 🎉（part2400）")
