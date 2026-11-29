// smoke パート1080（SD24 青 001〜004：処理順の表 SD24_PLAN_blue.md の「テスト」欄。期待値役が効果文だけから書いた）
import { assert, getCard } from "./helpers"
import { scenario } from "./scenario"
import { ans, B1, B2, B3, B4, B5, NEXUS, NOISE, R3, R4, ARMOR, SELF_DESTROY, nm, skip, top, verify, yes } from "./sd24blue"

const C001 = "SD24-001"
const C002 = "SD24-002"
const C003 = "SD24-003"
const C004 = "SD24-004"
const U008 = "SD24-008"
const U009 = "SD24-009"

console.log("=== 前提: カードの機械確認 ===")
{
    verify(C001, "巨人兵士マキウス", "spirit", 1, "blue")
    verify(C002, "黒き戦士クレイトス", "spirit", 2, "blue")
    verify(C003, "巨人教師アリストテレス", "spirit", 3, "blue")
    verify(C004, "騎将フィロタス", "spirit", 4, "blue")
    verify(U008, "剣将スティオン", "ultimate", 5, "blue")
    verify(NEXUS, "鎖縛の武舞台", "nexus", 3, "blue")
    verify(B1, "槍兵のジェフリー", "spirit", 1, "blue")
    verify(R3, "メタルバーン", "spirit", 3, "red")
    verify(R4, "ワイアーム", "spirit", 4, "red")
    verify(ARMOR, "機人ヴェルンド", "spirit", 1, "white")
    verify(SELF_DESTROY, "ライフチェイン", "magic", 5, "green")
    assert(getCard(B1).family.includes("闘神"), "B1は系統：闘神")
}

// 相手の R3（BP3000）が攻撃し、自分の blocker（label）がブロックして負けるまで。相手のターン・アタックステップ開始
const oppAttackAndBlock = (t: Parameters<Parameters<typeof scenario>[0]["steps"]>[0], blocker: string): void => {
    t.act("opp", { type: "attack", instanceId: t.id("メタルバーン") })
    t.closeFlash()
    t.act("me", { type: "block", instanceId: t.id(blocker) })
    t.closeFlash()
}

console.log("=== 001-1 動く：相手のスピリットとのバトルで破壊され、ネクサスを手札に加える ===")
scenario({
    name: "sd24-001-battle",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C001 }], deck: top(NEXUS, B1, B2) }, opp: { spirits: [{ card: R3 }] } },
    steps(t) {
        oppAttackAndBlock(t, "巨人兵士マキウス")
        ans(t, yes)
        ans(t, { type: "resolveChoice", cardIndex: 0 }) // 手札に加えるネクサス
        ans(t, { type: "resolveChoice", cardIndex: 0 }) // 残りの戻す順（1枚目）
        ans(t, { type: "resolveChoice", cardIndex: 0 }) // 残りの戻す順（2枚目）
    },
    expect: [
        "自分.巨人兵士マキウス.場所: フィールド → なし",
        `自分.手札: なし → ${nm(NEXUS)}`,
        "自分.デッキ枚数: 40 → 39",
        "自分.トラッシュ: なし → 巨人兵士マキウス",
        "相手.メタルバーン.疲労: false → true",
    ],
    ignore: NOISE,
})

console.log("=== 001-1 動かない：確認を断ったら何も加えない ===")
scenario({
    name: "sd24-001-decline",
    start: { turn: "opp", phase: "attack", interactive: true, me: { spirits: [{ card: C001 }], deck: top(NEXUS, B1, B2) }, opp: { spirits: [{ card: R3 }] } },
    steps(t) {
        oppAttackAndBlock(t, "巨人兵士マキウス")
        ans(t, skip)
    },
    expect: ["自分.巨人兵士マキウス.場所: フィールド → なし", "自分.トラッシュ: なし → 巨人兵士マキウス", "相手.メタルバーン.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 001-1 動かない：3枚にネクサスが無ければ加えず、全部デッキの上に戻す ===")
scenario({
    name: "sd24-001-nonexus",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C001 }], deck: top(B1, B2, B3) }, opp: { spirits: [{ card: R3 }] } },
    steps(t) {
        oppAttackAndBlock(t, "巨人兵士マキウス")
        ans(t, yes)
        for (let i = 0; i < 3; i++) ans(t, { type: "resolveChoice", cardIndex: 0 })
    },
    expect: ["自分.巨人兵士マキウス.場所: フィールド → なし", "自分.トラッシュ: なし → 巨人兵士マキウス", "相手.メタルバーン.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 001-1 動かない：自分のマジックで破壊されたときは誘発しない ===")
scenario({
    name: "sd24-001-own-magic",
    start: { me: { spirits: [{ card: C001 }], hand: [SELF_DESTROY], deck: top(NEXUS, B1, B2) } },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        ans(t, yes)
    },
    expect: ["自分.巨人兵士マキウス.場所: フィールド → なし", "自分.手札: ライフチェイン → なし", `自分.トラッシュ: なし → ${nm(C001, SELF_DESTROY)}`],
    ignore: NOISE,
})

console.log("=== 001-1 動かない：維持コア割れの消滅では誘発しない ===")
scenario({
    name: "sd24-001-vanish",
    start: { me: { spirits: [{ card: C001 }], deck: top(NEXUS, B1, B2) } },
    steps(t) {
        t.act("me", { type: "moveCore", instanceId: t.id("巨人兵士マキウス"), direction: "remove", confirmDeplete: true })
        ans(t, yes)
    },
    expect: ["自分.巨人兵士マキウス.場所: フィールド → なし", "自分.トラッシュ: なし → 巨人兵士マキウス"],
    ignore: NOISE,
})

console.log("=== 002-1 動く：バトルで破壊され、コスト2以下の相手のスピリットを破壊する（アルティメットなし） ===")
scenario({
    name: "sd24-002-cost2",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C002 }] }, opp: { spirits: [{ card: R3 }, { card: "BS01-002", label: "コスト1" }] } },
    steps(t) {
        oppAttackAndBlock(t, "黒き戦士クレイトス")
    },
    expect: [
        "自分.黒き戦士クレイトス.場所: フィールド → なし",
        "自分.トラッシュ: なし → 黒き戦士クレイトス",
        "相手.メタルバーン.疲労: false → true",
        "相手.コスト1.場所: フィールド → なし",
        "相手.トラッシュ: なし → ロクケラトプス",
    ],
    ignore: NOISE,
})

console.log("=== 002-1 動く：自分のアルティメットがいればコスト3以下（攻撃してきたメタルバーン）を破壊する ===")
scenario({
    name: "sd24-002-cost3",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C002 }], ultimates: [{ card: U009 }] }, opp: { spirits: [{ card: R3 }] } },
    steps(t) {
        oppAttackAndBlock(t, "黒き戦士クレイトス")
    },
    expect: [
        "自分.黒き戦士クレイトス.場所: フィールド → なし",
        "自分.トラッシュ: なし → 黒き戦士クレイトス",
        "相手.メタルバーン.場所: フィールド → なし",
        "相手.トラッシュ: なし → メタルバーン",
    ],
    ignore: NOISE,
})

console.log("=== 002-1 動かない：アルティメットがいなければコスト3は選べず不発 ===")
scenario({
    name: "sd24-002-no-ult",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C002 }] }, opp: { spirits: [{ card: R3 }] } },
    steps(t) {
        oppAttackAndBlock(t, "黒き戦士クレイトス")
    },
    expect: ["自分.黒き戦士クレイトス.場所: フィールド → なし", "自分.トラッシュ: なし → 黒き戦士クレイトス", "相手.メタルバーン.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 002-1 動かない：相手のアルティメットしかいなければ不発（アルティメットは選べない） ===")
scenario({
    name: "sd24-002-opp-ult-only",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C002 }] }, opp: { ultimates: [{ card: U008 }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("剣将スティオン") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("黒き戦士クレイトス") })
        t.closeFlash()
    },
    expect: ["自分.黒き戦士クレイトス.場所: フィールド → なし", "自分.トラッシュ: なし → 黒き戦士クレイトス", "相手.剣将スティオン.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 002-1 動かない：コスト2以下の候補が【装甲：青】で効果を受けないときは不発 ===")
scenario({
    name: "sd24-002-armor",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C002 }] }, opp: { spirits: [{ card: R3 }, { card: ARMOR }] } },
    steps(t) {
        oppAttackAndBlock(t, "黒き戦士クレイトス")
    },
    expect: ["自分.黒き戦士クレイトス.場所: フィールド → なし", "自分.トラッシュ: なし → 黒き戦士クレイトス", "相手.メタルバーン.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 002-1 動かない：消滅では誘発しない ===")
scenario({
    name: "sd24-002-vanish",
    start: { me: { spirits: [{ card: C002 }] }, opp: { spirits: [{ card: "BS01-002", label: "コスト1" }] } },
    steps(t) {
        t.act("me", { type: "moveCore", instanceId: t.id("黒き戦士クレイトス"), direction: "remove", confirmDeplete: true })
        ans(t, yes)
    },
    expect: ["自分.黒き戦士クレイトス.場所: フィールド → なし", "自分.トラッシュ: なし → 黒き戦士クレイトス"],
    ignore: NOISE,
})

console.log("=== 003-1 動く：メインステップに闘神のアルティメットを召喚し、ボイドのコア1個が乗る ===")
scenario({
    name: "sd24-003-summon",
    start: { me: { spirits: [{ card: C003 }], hand: [U008] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: ["自分.巨人教師アリストテレス.コア: 1 → 2", "自分.手札: 剣将スティオン → なし", "自分.剣将スティオン.場所: なし → アルティメット"],
    ignore: /リザーブ|トラッシュのコア|^自分\.剣将スティオン\.(疲労|コア|Lv|BP)$/,
})

console.log("=== 003-1 動かない：闘神のスピリットの召喚では乗らない ===")
scenario({
    name: "sd24-003-spirit",
    start: { me: { spirits: [{ card: C003 }], hand: [B1] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: ["自分.手札: 槍兵のジェフリー → なし", "自分.槍兵のジェフリー.場所: なし → フィールド"],
    ignore: /リザーブ|トラッシュのコア|^自分\.槍兵のジェフリー\.(疲労|コア|Lv|BP)$/,
})

console.log("=== 004-1 動く：アタック時にネクサスを疲労させて回復する ===")
scenario({
    name: "sd24-004-recover",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: C004 }], nexuses: [{ card: NEXUS, cores: 0 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("騎将フィロタス") })
        ans(t, yes)
        ans(t, { type: "resolveChoice", instanceId: t.id("鎖縛の武舞台") })
    },
    expect: ["自分.鎖縛の武舞台.疲労: false → true"],
})

console.log("=== 004-1 動かない：ネクサスが無ければ回復できない ===")
scenario({
    name: "sd24-004-no-nexus",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: C004 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("騎将フィロタス") })
        ans(t, yes)
    },
    expect: ["自分.騎将フィロタス.疲労: false → true"],
})

console.log("=== 004-1 動かない：ネクサスが全部疲労していれば回復できない ===")
scenario({
    name: "sd24-004-nexus-rested",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: C004 }], nexuses: [{ card: NEXUS, cores: 0, rested: true }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("騎将フィロタス") })
        ans(t, yes)
    },
    expect: ["自分.騎将フィロタス.疲労: false → true"],
})

console.log("=== 004-1 動かない：確認を断れば回復しない ===")
scenario({
    name: "sd24-004-decline",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: C004 }], nexuses: [{ card: NEXUS, cores: 0 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("騎将フィロタス") })
        ans(t, skip)
    },
    expect: ["自分.騎将フィロタス.疲労: false → true"],
})

console.log("=== 004-1 動かない：ターンに1回まで（2回目のアタックでは回復できない） ===")
scenario({
    name: "sd24-004-once",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: C004 }], nexuses: [{ card: NEXUS, cores: 0, label: "ネクサスA" }, { card: NEXUS, cores: 0, label: "ネクサスB" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("騎将フィロタス") })
        ans(t, yes)
        ans(t, { type: "resolveChoice", instanceId: t.id("ネクサスA") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        t.act("me", { type: "attack", instanceId: t.id("騎将フィロタス") })
        ans(t, yes)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: ["自分.ネクサスA.疲労: false → true", "自分.騎将フィロタス.疲労: false → true", "相手.ライフ: 5 → 3"],
    ignore: NOISE,
})

console.log("=== 004-2 動く：強襲を持つスピリットのアタックを相手のアルティメットがブロックして BP+10000 ===")
scenario({
    name: "sd24-004-bonus",
    start: { phase: "attack", me: { spirits: [{ card: C004, cores: 2 }] }, opp: { ultimates: [{ card: U008 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("騎将フィロタス") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("剣将スティオン") })
    },
    expect: ["自分.騎将フィロタス.疲労: false → true", "自分.騎将フィロタス.BP: 4000 → 14000", "相手.剣将スティオン.疲労: false → true"], // ブロックしたら疲労する
})

console.log("=== 004-2 動かない：相手のスピリットにブロックされたときは+されない ===")
scenario({
    name: "sd24-004-spirit-block",
    start: { phase: "attack", me: { spirits: [{ card: C004, cores: 2 }] }, opp: { spirits: [{ card: R3 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("騎将フィロタス") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("メタルバーン") })
    },
    expect: ["自分.騎将フィロタス.疲労: false → true", "相手.メタルバーン.疲労: false → true"],
})

console.log("=== 004-2 動かない：強襲を持たない自分のスピリットでは+されない ===")
scenario({
    name: "sd24-004-no-assault",
    start: { phase: "attack", me: { spirits: [{ card: C004, cores: 2 }, { card: B4 }] }, opp: { ultimates: [{ card: U008 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ディープ・アーノルド") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("剣将スティオン") })
    },
    expect: ["自分.ディープ・アーノルド.疲労: false → true", "相手.剣将スティオン.疲労: false → true"],
})

console.log("=== 004-2 動かない：Lv1 では発揮しない ===")
scenario({
    name: "sd24-004-lv1",
    start: { phase: "attack", me: { spirits: [{ card: C004, cores: 1 }] }, opp: { ultimates: [{ card: U008 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("騎将フィロタス") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("剣将スティオン") })
    },
    expect: ["自分.騎将フィロタス.疲労: false → true", "相手.剣将スティオン.疲労: false → true"],
})

console.log("=== 004-2 動かない：ブロックされなければ+されない ===")
scenario({
    name: "sd24-004-unblocked",
    start: { phase: "attack", me: { spirits: [{ card: C004, cores: 2 }] }, opp: { ultimates: [{ card: U008 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("騎将フィロタス") })
    },
    expect: ["自分.騎将フィロタス.疲労: false → true"],
})

console.log("=== 004-2 動かない：バトルが終われば+10000 は消える ===")
scenario({
    name: "sd24-004-bonus-gone",
    start: { phase: "attack", me: { spirits: [{ card: C004, cores: 2 }] }, opp: { ultimates: [{ card: U008 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("騎将フィロタス") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("剣将スティオン") })
        t.closeFlash()
    },
    expect: ["自分.騎将フィロタス.疲労: false → true", "相手.剣将スティオン.場所: アルティメット → なし", "相手.トラッシュ: なし → 剣将スティオン"],
    ignore: NOISE,
})

console.log("すべてのチェックに合格しました 🎉（part1080）")
