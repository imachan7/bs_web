// smoke パート1090（SD19 赤 008・009 アルティメット：処理順の表 SD19_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import { U008, U009, redSpiritConditionScenes, uTriggerScenes, verify, verifySD19 } from "./sd19red"

console.log("=== 前提: カードの機械確認 ===")
verifySD19()
verify(U008, "アルティメット・ゴラドン", "ultimate", 4, "red")
verify(U009, "ドラグノ究極兵", "ultimate", 5, "red")

console.log("=== 008-1 召喚条件：自分の赤スピリット1体以上 ===")
redSpiritConditionScenes(U008, "アルティメット・ゴラドン", 4)

console.log("=== 008-2 Uトリガー（Lv4：3コア。コスト3の札でヒット。Lv3 では行わない） ===")
uTriggerScenes({ ult: U008, name: "アルティメット・ゴラドン", hitCost: 3, cores: 3, noTriggerCores: 1 })

console.log("=== 009-1 召喚条件：自分の赤スピリット1体以上 ===")
redSpiritConditionScenes(U009, "ドラグノ究極兵", 5)

console.log("=== 009-2 Uトリガー（Lv3：1コア。コスト4の札でヒット） ===")
uTriggerScenes({ ult: U009, name: "ドラグノ究極兵", hitCost: 4, cores: 1 })

console.log("=== 009-2 Uトリガー（Lv4：3コアでも行う）。ヒットしたスピリットのブロックだけ確かめる ===")
uTriggerScenes({ ult: U009, name: "ドラグノ究極兵", hitCost: 4, cores: 3, suffix: "-lv4" })

console.log("すべてのチェックに合格しました 🎉（part1090）")
