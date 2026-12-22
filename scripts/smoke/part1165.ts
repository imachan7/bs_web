// smoke パート1165（BS24 白 W3：106・107・108・X06。docs/design/BS24_PLAN_white.md）
// 新しい部品は無し。処理順が結果を変える節（108-1 の回復数で戻す数が決まる・107 の戻し→コア除去の順・106 のバースト→フラッシュ支払い→バトル終了時の順）だけ場面を書く
import { assert, getCard } from "./helpers"
import { scenario } from "./scenario"

const WALL = "BS24-106" // アルティメットウォール（白・マジック・コスト4）
const NEBULA = "BS24-107" // ドリームネビュラ（白・マジック・コスト4）
const SUPPRESS = "BS24-108" // サプレッション（白・マジック・コスト8）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・Lv3 BP4000）
const AIBAAN = "BS01-005" // アイバーン（赤・コスト2・バニラ・Lv1 BP2000）
const BELL = "BS01-089" // デュアルキャノン・ベル（白・コスト4・バニラ・Lv1 BP3000）
const DIONEMAN = "BS01-039" // 怪人ディオネマン（紫・コスト4・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(WALL).name === "アルティメットウォール" && getCard(WALL).type === "magic" && getCard(WALL).cost === 4, "WALLはコスト4のマジック")
    assert(getCard(NEBULA).name === "ドリームネビュラ" && getCard(NEBULA).type === "magic", "NEBULAはマジック")
    assert(getCard(SUPPRESS).name === "サプレッション" && getCard(SUPPRESS).cost === 8, "SUPPRESSはコスト8のマジック")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(BELL).cost === 4 && getCard(DIONEMAN).colors.includes("purple"), "BELLはコスト4・DIONEMANは紫")
}

// 108-1：疲労していた2体だけが数えられ、相手のスピリット2体が戻る（BP最大から選ぶのでコスト4のベル2体が戻り、アタッカーは残る）
scenario({
    name: "sup108refresh2return2",
    start: {
        turn: "opp",
        phase: "attack",
        me: {
            reserve: 20,
            hand: [SUPPRESS],
            spirits: [
                { card: VANILLA, label: "回復A", rested: true },
                { card: VANILLA, label: "回復B", rested: true },
            ],
        },
        opp: {
            spirits: [
                { card: VANILLA, label: "アタッカー" },
                { card: BELL, label: "ベルA" },
                { card: BELL, label: "ベルB" },
            ],
        },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("アタッカー") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: [
        "自分.回復A.疲労: true → false",
        "自分.回復B.疲労: true → false",
        "自分.手札: サプレッション → なし",
        "自分.トラッシュ: なし → サプレッション",
        "自分.トラッシュのコア: 0 → 8",
        "自分.リザーブ: 20 → 13",
        "自分.ライフ: 5 → 4",
        "相手.アタッカー.疲労: false → true",
        "相手.ベルA.場所: フィールド → なし",
        "相手.ベルB.場所: フィールド → なし",
        "相手.手札: なし → デュアルキャノン・ベル、デュアルキャノン・ベル",
        "相手.リザーブ: 10 → 12",
    ],
})

// 108-1の動かない場面：すでに回復状態の体は数えないので、戻す数は0
scenario({
    name: "sup108alreadyReady",
    start: {
        turn: "opp",
        phase: "attack",
        me: {
            reserve: 20,
            hand: [SUPPRESS],
            spirits: [
                { card: VANILLA, label: "回復A" },
                { card: VANILLA, label: "回復B" },
            ],
        },
        opp: {
            spirits: [
                { card: VANILLA, label: "アタッカー" },
                { card: BELL, label: "ベルA" },
                { card: BELL, label: "ベルB" },
            ],
        },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("アタッカー") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: [
        "自分.手札: サプレッション → なし",
        "自分.トラッシュ: なし → サプレッション",
        "自分.トラッシュのコア: 0 → 8",
        "自分.リザーブ: 20 → 13",
        "自分.ライフ: 5 → 4",
        "相手.アタッカー.疲労: false → true",
    ],
})

// 107：紫シンボル2つで戻し＋コア除去＋ドロー。戻したスピリットのコアは取れない（Q25275）
scenario({
    name: "nebulaPurple2",
    start: {
        turn: "me",
        phase: "attack",
        me: {
            reserve: 20,
            hand: [NEBULA],
            spirits: [
                { card: DIONEMAN, label: "紫A" },
                { card: DIONEMAN, label: "紫B" },
            ],
        },
        opp: { spirits: [{ card: VANILLA, label: "雑魚", cores: 3 }, { card: AIBAAN, label: "アイバーン", cores: 2 }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("紫A") })
        t.act("opp", { type: "pass" })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.紫A.疲労: false → true",
        "自分.手札: ドリームネビュラ → ロクケラトプス",
        "自分.デッキ枚数: 40 → 39",
        "自分.トラッシュ: なし → ドリームネビュラ",
        "自分.トラッシュのコア: 0 → 4",
        "自分.リザーブ: 20 → 16",
        "相手.雑魚.場所: フィールド → なし",
        "相手.手札: なし → ロクケラトプス",
        "相手.アイバーン.コア: 2 → 1",
        "相手.リザーブ: 10 → 15",
        "相手.ライフ: 5 → 4",
    ],
})

// 107の動かない場面：紫シンボルが無ければ戻すだけで、コアもドローも無い
scenario({
    name: "nebulaNoPurple",
    start: {
        turn: "me",
        phase: "attack",
        me: {
            reserve: 20,
            hand: [NEBULA],
            spirits: [{ card: VANILLA, label: "赤のみ" }],
        },
        opp: { spirits: [{ card: VANILLA, label: "雑魚", cores: 3 }, { card: AIBAAN, label: "アイバーン", cores: 2 }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("赤のみ") })
        t.act("opp", { type: "pass" })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.赤のみ.疲労: false → true",
        "自分.手札: ドリームネビュラ → なし",
        "自分.トラッシュ: なし → ドリームネビュラ",
        "自分.トラッシュのコア: 0 → 4",
        "自分.リザーブ: 20 → 16",
        "相手.雑魚.場所: フィールド → なし",
        "相手.手札: なし → ロクケラトプス",
        "相手.リザーブ: 10 → 14",
        "相手.ライフ: 5 → 4",
    ],
})

// 106：ライフを減らされた後にバーストが発動し、フラッシュ効果（コスト支払い・コスト3以下3体戻し）が続き、バトル終了時にアタックステップが終わる
scenario({
    name: "wallBurstThenPay",
    start: {
        turn: "opp",
        phase: "attack",
        me: { reserve: 20, burst: WALL },
        opp: {
            spirits: [
                { card: BELL, label: "アタッカー" },
                { card: VANILLA, label: "雑魚A" },
                { card: VANILLA, label: "雑魚B" },
            ],
        },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("アタッカー") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
        assert(t.state.turnPlayer === t.me && t.state.phase === "main", "バトル終了時にアタックステップが終わり、相手ターンが終わっている")
        assert(t.inst("アタッカー") !== undefined, "コスト4のアタッカーは戻されず場に残る")
    },
    expect: [
        "自分.ライフ: 5 → 4",
        "自分.リザーブ: 20 → 22",
        "自分.手札: なし → ロクケラトプス",
        "自分.デッキ枚数: 40 → 39",
        "自分.バースト: アルティメットウォール → なし",
        "自分.トラッシュ: なし → アルティメットウォール",
        "相手.アタッカー.疲労: false → true",
        "相手.雑魚A.場所: フィールド → なし",
        "相手.雑魚B.場所: フィールド → なし",
        "相手.手札: なし → ロクケラトプス、ロクケラトプス",
        "相手.リザーブ: 10 → 12",
    ],
})

// 106の動かない場面：ブロックしてライフが減らなければバーストは発動しない
scenario({
    name: "wallNoLifeLoss",
    start: {
        turn: "opp",
        phase: "attack",
        me: { reserve: 20, burst: WALL, spirits: [{ card: BELL, label: "ブロッカー" }] },
        opp: { spirits: [{ card: VANILLA, label: "アタッカー" }] },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("アタッカー") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
        assert(t.state.phase === "attack", "ライフが減っていないのでアタックステップは続く")
        assert(t.state.players[t.me].burst === WALL, "バーストは発動していない")
    },
    expect: [
        "自分.ブロッカー.疲労: false → true",
        "相手.アタッカー.場所: フィールド → なし",
        "相手.トラッシュ: なし → ロクケラトプス",
        "相手.リザーブ: 10 → 11",
    ],
})

console.log("すべてのチェックに合格しました 🎉（part1165）")
