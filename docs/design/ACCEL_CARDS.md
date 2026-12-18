# 十二神皇編【アクセル】関連カード分類（85枚）

対象：`data/staging/BS35.json`〜`BS39.json`・`BSC28.json`・`BSC29.json`・`LM16.json` のうち、効果文に `【アクセル` を含む85枚（BS35・BS36は0枚、BS37: 53枚、BS38: 14枚、BS39: 9枚、BSC28: 3枚、BSC29: 3枚、LM16: 3枚）。

## 分類ごとの枚数

- **今書ける**：32枚（うち7枚は系統「異魔神」参照のみで左右合体を使わない `BS38-RV019`・`BSC29-001`〜`003`・`LM16-01`〜`03`）
- **段1待ち**：6枚（【封印】【封印時】【封印中】が要る）
- **段3待ち**：2枚（異魔神ブレイヴの左右合体が要る）
- **段4待ち／不明**：45枚（`Keyword` に `"accel"` 未定義、手元【アクセル】参照・手元常駐効果・手元回収、および【フレンド】【増食】ほか）
- **合計**：85枚

※ 【アクセル】の基本器は `handActivated`（`cost: { pay, reduction }`, `timing: "flash" | "main"`, `asSpiritEffect: true`）＋ `sequence`（`settleDerived`, `redirectUsedMagic { to: "tegamoto" }`）。Q番号は `docs/design/BS37_QA.md`〜`BS39_QA.md`・`BSC28_QA.md`・`BSC29_QA.md` の該当項目。

## Claude の見直し（2026-12-18）

- 「段4待ち／不明」の多くは小さいキーワードではなく**段2 の残りの部品**：手元の【アクセル】持ちのスピリットカードを数える・選ぶ／手元から回収・召喚する／「自分の【アクセル】効果発揮後」の出来事。段2 の追加の部品として設計する（`"accel"` のキーワードを足す形にするかは設計で決める）
- 【トリガーカウンター】は型にある（`server/src/types/keyword.ts`）。スピリットカードで使えるかは未確認
- BS38-X01 の `redirectUsedMagic { to: "summonFree" }` は今のコードに無い（行き先は `tegamoto` だけ）

## 一覧表

| cardId | 名前 | 種類 | 【アクセル】の節の中身（タイミング・コストと軽減・効果を短く） | 同じカードのほかの節が使うもの | 分類 |
| --- | --- | --- | --- | --- | --- |
| BS37-004 | スピノスレッガー | spirit | Fl 4(2)：自スピ全BP+5000（Q5982） | なし | 今書ける（`handActivated`, `sequence`, `timedEffect`, `bp`, `settleDerived`, `redirectUsedMagic`） |
| BS37-005 | 壬獣アクセルエッジ | spirit | Fl 5(赤2白2)：BP6000以下相手スピ1破壊→1ドロー（Q5983） | 召喚時：相手ネクサス1破壊 | 今書ける（`handActivated`, `sequence`, `destroy`, `draw`, `settleDerived`, `redirectUsedMagic` / `triggered`, `destroy`） |
| BS37-010 | 庚獣ゴールデン・アクセル・タイガー | spirit | Fl 4(赤2白1)：BP5000以下相手スピ1破壊可→そうしたとき神皇/十冠自スピ1回復（Q5987） | 【合体時】Lv2ア/ブ時：BP10000以下相手スピ1破壊でターン1回復 | 今書ける（`handActivated`, `sequence`, `pay`, `destroy`, `refresh`, `settleDerived`, `redirectUsedMagic` / `triggered`, `pay`, `destroy`, `refresh`） |
| BS37-012 | 庚の加速龍タービュランス | spirit | Main 4(2)：2ドロー（Q5988） | 召喚時：手元の【アクセル】持ちスピ好きなだけ無償召喚／Lv2ア時：BP15000以下相手スピ1破壊 | 段4待ち／不明（召喚時：`Keyword` に `"accel"` が無く【アクセル】持ちを絞れない） |
| BS37-013 | クルセイダードラゴン | spirit | Fl 4(2)：相手スピ1のコア2→リザーブ（Q5989） | なし | 今書ける（`handActivated`, `sequence`, `removeCores`, `settleDerived`, `redirectUsedMagic`） |
| BS37-014 | ミストバット | spirit | なし（参照のみ） | Lv1-2：自分の【アクセル】効果発揮後、自リザーブ1→自ライフ（重複不可） | 段4待ち／不明（Lv1-2：`fieldEvent` に自分の【アクセル】効果発揮後イベントが無い） |
| BS37-015 | 美麗鬼アラ | spirit | Fl 3(2)：1ドロー（Q5990） | 召喚時：手元の【アクセル】持ちスピ1枚につき1ドロー | 段4待ち／不明（召喚時：`EffectCounter` に手元【アクセル】スピリット枚数が無い） |
| BS37-016 | 獅死龍王リチャード1世 | spirit | なし（参照のみ） | Lv1-3破壊時：コアトラッシュで残る／Lv2-3ア時：自分の【アクセル】効果で相手スピ/アル消滅・破壊時ライフ1減 | 段4待ち／不明（Lv2-3：自分の【アクセル】効果による消滅・破壊の誘発器が無い） |
| BS37-017 | 戊の四騎龍ブラックライダー | spirit | Fl 5(3)：トラッシュの死竜スピ1無償召喚（Q5991） | 召喚時：相手スピのコア1→リザーブ | 今書ける（`handActivated`, `sequence`, `moveCards`, `settleDerived`, `redirectUsedMagic` / `triggered`, `removeCores`） |
| BS37-018 | 戦鬼ナサローク | spirit | なし（参照のみ） | 破壊時：手元かトラッシュの【アクセル】持ちスピ1回収 | 段4待ち／不明（破壊時：`moveCards` に `from: "tegamoto"` が無く `Keyword` に `"accel"` も無い） |
| BS37-020 | クルセイダージェネラス | spirit | Fl 3(2)：相手が相手スピ1破壊→自分が自スピ1破壊（Q5992） | 召喚時：手元の【アクセル】持ちスピ1枚につき相手スピのコア1→リザーブ | 段4待ち／不明（召喚時：`EffectCounter` に手元【アクセル】スピリット枚数が無い） |
| BS37-023 | 戦鬼ムルシエラ | spirit | Fl 6(3)：コア3以下相手スピ/アル全破壊（Q5995・Q5996） | 手元から召喚時：デッキ上3枚まで破棄し1枚につきコスト-1 | 段4待ち／不明（他節：手元から召喚時のデッキ破棄コスト軽減の器が無い） |
| BS37-026 | ロードバシリー | spirit | Fl 3(2)：相手スピ1疲労（Q5998） | Fl『お互いのアタックステップ』：手元からリザーブ払いで召喚可 | 段4待ち／不明（他節：`flashSummonFromHand` は手札専用で手元からのフラッシュ召喚が無い） |
| BS37-027 | ヒルスビートル | spirit | なし（参照のみ） | 【神速】／召喚時：手元の【アクセル】持ち緑スピ1無償召喚→ボイド2コア | 段4待ち／不明（召喚時：`Keyword` に `"accel"` が無く【アクセル】持ちを絞れない） |
| BS37-028 | 蜂人ルリモン・B | spirit | Fl 2(1)：自スピ1体BP+5000（Q6000） | Fl『お互いのアタックステップ』：手元からリザーブ払いで召喚可 | 段4待ち／不明（他節：`flashSummonFromHand` は手札専用で手元からのフラッシュ召喚が無い） |
| BS37-029 | ハイカラ忍者バーバリホッパー | spirit | Fl 3(2)：自スピ1に「アタック時BP比べ相手スピ/アルのみ破壊時、相手ライフ1→トラッシュ」付与（Q6001） | Lv2ア/ブ時：手札に戻ることで自スピ1回復 | 今書ける（`handActivated`, `sequence`, `timedEffect`, `grantTrigger`, `lifeCrush`, `settleDerived`, `redirectUsedMagic` / `triggered`, `pay`, `return`, `refresh`） |
| BS37-030 | ウィリー・コヨーテ | spirit | なし（参照のみ） | アタック時：ボイド1／Lv2-3：自分の【アクセル】効果発揮後回復 | 段4待ち／不明（Lv2-3：`fieldEvent` に自分の【アクセル】効果発揮後イベントが無い） |
| BS37-033 | 蒼き蜂皇オオセイボゥ・A | spirit | Fl 4(2)：相手スピ2疲労（Q6004） | 召喚時：ボイド3コア or 疲労相手スピ3手札戻し／Lv2ア時：ターン1回復 | 今書ける（`handActivated`, `sequence`, `exhaust`, `settleDerived`, `redirectUsedMagic` / `triggered`, `chooseActionMode`, `placeCores`, `return`, `refresh`） |
| BS37-035 | 乙騎士ハルパー・ゴルニス | spirit | Fl 5(3)：相手スピ3疲労（Q6006） | なし | 今書ける（`handActivated`, `sequence`, `exhaust`, `settleDerived`, `redirectUsedMagic`） |
| BS37-036 | キノグナトゥース | spirit | Fl 2(白1赤1)：自スピ全BP+3000（Q6007） | なし | 今書ける（`handActivated`, `sequence`, `timedEffect`, `bp`, `settleDerived`, `redirectUsedMagic`） |
| BS37-039 | 己械獣士ソリッド・ファルコ | spirit | Main 4(2)：デッキ上2オープン、機人スピ/アル1無償召喚、残りデッキ下（Q6010・Q6011） | Lv2：相手マジックの効果を受けない | 今書ける（`handActivated`, `sequence`, `revealOpen`, `moveCards`, `settleDerived`, `redirectUsedMagic` / `immunityGrant`） |
| BS37-040 | 機巧武者E-ナオマサ | spirit | Fl 4(2)：このバトル終了時アタックステップ終了（Q6012） | なし | 今書ける（`handActivated`, `sequence`, `endAttackStepAfterBattle`, `settleDerived`, `redirectUsedMagic`） |
| BS37-041 | 己械人シェパードール | spirit | Fl 5(白2赤1)：このターン、コスト4以上相手スピ/アルのアタックで自ライフ減らない（Q6013・Q6014） | なし | 今書ける（`handActivated`, `sequence`, `timedEffect`, `playerRule`, `lifeGuard`, `settleDerived`, `redirectUsedMagic`） |
| BS37-043 | 恐竜機ブラキオックス | spirit | なし（参照のみ） | 【超装甲：赤/紫/青】／Lv2自メイン：【アクセル】持ち自スピ召喚時ボイド1 | 段4待ち／不明（Lv2：`Keyword` に `"accel"` が無く【アクセル】持ち召喚を絞れない） |
| BS37-044 | 丁の恐竜機ディノニク・ウォーカー | spirit | Fl 5(3)：相手スピ/アル1手札戻し（Q6019・Q6020） | 召喚時：デッキ上5オープン、ブレイヴと神皇スピ1枚ずつ回収、残り破棄 | 今書ける（`handActivated`, `sequence`, `return`, `settleDerived`, `redirectUsedMagic` / `triggered`, `sequence`, `revealOpen`, `moveCards`） |
| BS37-045 | 恐竜機トリケラ・ビークル | spirit | なし（参照のみ） | アタック時：相手スピ1手札戻し可→【アクセル】持ち自スピ1手札戻し／【合体時】Lv2ア/ブ時：ターン1回復 | 段4待ち／不明（アタック時：`Keyword` に `"accel"` が無く【アクセル】持ちを絞れない） |
| BS37-049 | レーシングペンタン | spirit | Fl 4(2)：相手スピ/アル1のシンボル0固定（Q6030・Q6031） | 手元：相手の効果で自ライフ減るとき破棄でライフ減らない | 段4待ち／不明（他節：手元から破棄して相手効果のライフ減少を防ぐ器が無い） |
| BS37-050 | 壬の火猿ニーラ | spirit | Fl 3(2)：バトル解決時BP高い方が破壊（Q6032・Q6033） | Lv2-3ア/ブ時：相手スピ1BP-5000、BP0破壊 | 今書ける（`handActivated`, `sequence`, `timedEffect`, `invertBattleWinner`, `settleDerived`, `redirectUsedMagic` / `triggered`, `sequence`, `bpMinus`, `destroy`） |
| BS37-051 | 戊の水猿スシェーナ | spirit | なし（参照のみ） | 召喚時：デッキ上4オープン、想獣スピ1か【アクセル】持ちスピ1回収、残り破棄 | 段4待ち／不明（召喚時：`Keyword` に `"accel"` が無く【アクセル】持ちを絞れない） |
| BS37-053 | 美食の妖精ロゼット | spirit | なし（参照のみ） | Lv1-3お互いのアタックステップ：自分の【アクセル】効果発揮後1ドロー／Lv2-3：相手破壊時1ドロー＆同状態残る | 段4待ち／不明（Lv1-3：`fieldEvent` に自分の【アクセル】効果発揮後イベントが無い） |
| BS37-054 | 庚の猿王子アンガダ | spirit | なし（参照のみ） | 猿/申スピ相手効果破壊時疲労残／Lv2-3お互いのアタックステップ：自分の【アクセル】効果発揮後相手スピ1BP-5000＆BP0破壊 | 段4待ち／不明（Lv2-3：`fieldEvent` に自分の【アクセル】効果発揮後イベントが無い） |
| BS37-055 | 猿道士オンコット | spirit | Fl 8(4)：自黄スピ全に黄シンボル+1（Q6037・Q6038） | 手元：相手の効果で自ライフ減るとき破棄でライフ減らない | 段4待ち／不明（他節：手元から破棄して相手効果のライフ減少を防ぐ器が無い） |
| BS37-056 | 美食の妖精アマンディーヌ | spirit | Fl 4(2)：相手スピ1BP-4000、BP0時破壊＆1ドロー（Q6039・Q6040） | 召喚時：デッキ上5オープン、ブレイヴと神皇スピ1枚ずつ回収、残り破棄 | 今書ける（`handActivated`, `sequence`, `bpMinus`, `destroy`, `if`, `draw`, `settleDerived`, `redirectUsedMagic` / `triggered`, `sequence`, `revealOpen`, `moveCards`） |
| BS37-059 | 甲の猿王スグリーヴァ | spirit | Fl 3(黄1青1)：想獣/闘神自スピ全に相手破壊時回復残付与（Q6044） | 【封印時】Lv2-3ア時：ターン1ボイド1→ライフで回復 | 段1待ち（他節：【封印時】が要る。アクセル側の期間つき破壊時残存も `TimedContent` 未対応） |
| BS37-060 | 巨人王子ラクシュマナ | spirit | Main 3(2)：2ドロー後2破棄（Q6045・Q6046・Q6047） | 手元：このカードのシンボルをフィールドにあるものとして扱う | 段4待ち／不明（他節：手元のカードのシンボルをフィールド扱いする器が無い） |
| BS37-061 | 巨人王子シャトルグナ | spirit | Fl 3(2)：コスト4以下相手スピ1破壊（Q6048・Q6049・Q6050） | 手元：このカードのシンボルをフィールドにあるものとして扱う | 段4待ち／不明（他節：手元のカードのシンボルをフィールド扱いする器が無い） |
| BS37-062 | 巨人姫シーター | spirit | なし（参照のみ） | 召喚時：手元【アクセル】スピ2枚につきボイド1／Lv2-3相手ア：闘神はブロックされない相手をブロック可 | 段4待ち／不明（召喚時：`EffectCounter` に手元【アクセル】スピリット枚数が無い） |
| BS37-063 | 己の爆獣ヨロイサイダー | spirit | Main 4(3)：3ドロー後2破棄（Q6051） | なし | 今書ける（`handActivated`, `sequence`, `draw`, `discard`, `settleDerived`, `redirectUsedMagic`） |
| BS37-064 | ナマケル | spirit | なし（参照のみ） | Lv1-2：手元【アクセル】スピ1枚につきデッキ破棄+1（重複不可）／Lv2自エンド：相手デッキ1破棄 | 段4待ち／不明（Lv1-2：手元【アクセル】スピリット枚数参照とデッキ破棄+の器が無い） |
| BS37-065 | 巨人王子バラタ | spirit | なし（参照のみ） | Lv1-2：手元【アクセル】スピ1枚につきBP+3000 | 段4待ち／不明（Lv1-2：`AuraCounter` に手元【アクセル】スピリット枚数が無い） |
| BS37-066 | イボイノコング | spirit | なし（参照のみ） | アタック時：相手合体ブレイヴコスト0扱いでコスト4以下相手スピ1破壊／Lv2自ア：手元【アクセル】スピ1枚につき相手手札マジックコスト+1 | 段4待ち／不明（Lv2：`AuraCounter` に手元【アクセル】スピリット枚数が無い） |
| BS37-069 | 巨人王子ラーマ | spirit | Fl 6(3)：最もコストの高い相手スピ/アル1破壊（Q6054・Q6055） | Lv2-3自ア：闘神自スピがアタックしている間、コスト4以下相手スピ/アル全ブロック不可 | 今書ける（`handActivated`, `sequence`, `destroy`, `settleDerived`, `redirectUsedMagic` / `fieldEvent`, `timedEffect`, `cantBlock`） |
| BS37-070 | 鳥巨人ジャターユ | spirit | Fl 5(青2黄1)：コスト5以下相手スピ1破壊（Q6058） | 召喚時：手元【アクセル】スピ1枚につきコスト6以下相手スピ1破壊 | 段4待ち／不明（召喚時：`EffectCounter` に手元【アクセル】スピリット枚数が無い） |
| BS37-071 | 帝釈天将インドラ | spirit | なし（参照のみ） | 手札召喚時：手元【アクセル】スピ1枚につきコスト-2／召喚時：コスト合計12破壊／Lv2ア時：自コスト以下破壊でライフ1減 | 段4待ち／不明（召喚コスト軽減：手元【アクセル】スピリット枚数参照が無い） |
| BS37-076 | 猿魔神 | brave | なし（参照のみ） | 異魔神ブレイヴ（右合体時：トラッシュ緑/黄/青【アクセル】スピ1回収／左合体時：コスト4以下破壊） | 段3待ち（異魔神ブレイヴの左右合体が要る。右合体時は【アクセル】参照も要る） |
| BS37-077 | 象魔神 | brave | なし（参照のみ） | 異魔神ブレイヴ（右合体時：コスト4以下破壊＆手元【アクセル】スピ枚数加算／左合体時：手札【アクセル】コスト-1） | 段3待ち（異魔神ブレイヴの左右合体が要る。【アクセル】参照・軽減も要る） |
| BS37-CP01 | 加速戦士リボル・レッド | spirit | Main 3(2)：デッキ上3オープン、【アクセル】持ち全回収、残り下（Q6087） | Lv2-3ア時：カード名の異なる「加速戦士」1体につき1ドロー | 段4待ち／不明（アクセル：`Keyword` に `"accel"` が無い／Lv2-3：同名除き「加速戦士」カウンタが無い） |
| BS37-CP02 | 加速戦士ゲイル・グリーン | spirit | Main 3(2)：デッキ上3オープン、【アクセル】持ち全回収、残り下（Q6089） | 召喚時：カード名の異なる「加速戦士」1体につきボイド1 | 段4待ち／不明（アクセル：`Keyword` に `"accel"` が無い／召喚時：同名除き「加速戦士」カウンタが無い） |
| BS37-CP03 | 加速戦士イエロー・マーリン | spirit | Main 3(2)：デッキ上3オープン、【アクセル】持ち全回収、残り下（Q6091） | 手元：相手の効果で自ライフ減るとき破棄でライフ減らない | 段4待ち／不明（アクセル：`Keyword` に `"accel"` が無い／他節：手元破棄のライフ減少防止が無い） |
| BS37-X03 | 加速癸鳥エアイレイザー | spirit | 特殊 5(緑2白2)：自アタックステップ相手マジック使用時効果発揮前に使用可、ただちに無効（Q6067・Q6068・Q6069） | 召喚時：相手スピ/アル2疲労 | 段4待ち／不明（アクセル：`handActivated` に相手マジック使用割り込み・無効化の器が無い） |
| BS37-X04 | 恐竜辛機ターボレックス | spirit | Fl 6(3)：相手スピ/アル1をデッキの上か下に戻す（Q6070） | Lv2-3自ア：神皇/十冠自スピアタック時相手スピ1デッキ上 | 今書ける（`handActivated`, `sequence`, `designate`, `chooseActionMode`, `return`, `settleDerived`, `redirectUsedMagic` / `fieldEvent`, `return`） |
| BS37-X05 | 申の十二神皇ハヌマーリン | spirit | なし（参照のみ） | 【封印】召喚時／お互いのアタックステップ手札【アクセル】無償使用→手元置かず無償召喚可／【封印中】Lv3 | 段1待ち（【封印】【封印中】が要る。手札【アクセル】無償使用も段4） |
| BS37-X06 | 維持神ヴィシューテン | spirit | なし（参照のみ） | Sバースト／Lv1-2：手元【アクセル】スピ枚数以下コストのマジック使用不可／Lv2ア/ブ時：手元青【アクセル】スピ1回収で回復 | 段4待ち／不明（Lv1-2・Lv2：手元【アクセル】スピリット枚数参照と `moveCards` `from: "tegamoto"` が無い） |
| BS38-045 | 広目天将ビルバクシャ | spirit | なし（参照のみ） | 召喚時：デッキ上3オープン【アクセル】スピ全手元／Lv2-3ア時：手元【アクセル】スピ枚数以下コスト相手スピ1破壊 | 段4待ち／不明（召喚時・Lv2-3：`Keyword` に `"accel"` と手元【アクセル】スピリット枚数参照が無い） |
| BS38-077 | スクロールドロー | magic | なし（参照のみ） | 手元【アクセル】スピ1枚につきコスト-1／Fl：コスト6以下破壊→2ドロー2破棄 | 段4待ち／不明（コスト軽減：手元【アクセル】スピリット枚数参照が無い） |
| BS38-CP07 | 丙の木猿ナラ | spirit | Fl 3(黄1青1)：手札【アクセル】スピ1手元置きで1ドロー（Q6213・Q1006） | 召喚時：手元の緑/黄/青【アクセル】スピ好きなだけ回収 | 段4待ち／不明（アクセル・召喚時：`Keyword` に `"accel"` と `moveCards` `from: "tegamoto"` が無い） |
| BS38-RV002 | 十字星竜サザンクロス・ドラゴン | spirit | Fl 5(3)：BP10000以下相手スピ1かBP15000以下相手アル1破壊（Q6166） | 【封印時】Lv3：赤シンボル+1 | 段1待ち（他節：【封印時】が要る） |
| BS38-RV003 | ヤシウム | spirit | Main 3(1)：トラッシュ赤スピ1回収（Q6167） | 召喚時：トラッシュのスピ/ブレイヴ1回収 | 今書ける（`handActivated`, `sequence`, `moveCards`, `settleDerived`, `redirectUsedMagic` / `triggered`, `moveCards`） |
| BS38-RV005 | 魔具使いのカエルム | spirit | Fl 4(2)：コア2以下相手スピ/アル1破壊（Q6168） | Lv2-3ア時：相手スピのコア1→リザーブ | 今書ける（`handActivated`, `sequence`, `destroy`, `settleDerived`, `redirectUsedMagic` / `triggered`, `removeCores`） |
| BS38-RV007 | 大水蛇ハイドロゲン | spirit | Main 4(2)：トラッシュの十冠紫スピか星魂紫ブレイヴ1無償召喚（Q6170） | 召喚時：十冠自スピ1体につき相手スピ/アルのコア1→リザーブ | 今書ける（`handActivated`, `sequence`, `moveCards`, `settleDerived`, `redirectUsedMagic` / `triggered`, `removeCores`） |
| BS38-RV012 | キグナ・スワンMk-II | spirit | Fl 2(1)：光導/星魂/神皇/十冠自スピ全BP+3000（Q6176・Q6177） | 手元：お互いのデッキはデッキ破棄効果でターン4枚以上破棄されない | 段4待ち／不明（他節：手元で発揮する継続効果・ターン破棄枚数上限の器が無い） |
| BS38-RV014 | 水晶魚クリスティール | spirit | Fl 2(1)：相手合体ブレイヴ1手札戻し（Q6179） | なし | 今書ける（`handActivated`, `sequence`, `return`, `settleDerived`, `redirectUsedMagic`） |
| BS38-RV016 | 星犬ポメラン | spirit | なし（参照のみ） | 相手破壊時：手元黄【アクセル】スピ1回収で疲労残 | 段4待ち／不明（破壊時：`moveCards` `from: "tegamoto"` と `Keyword` `"accel"` が無い） |
| BS38-RV017 | コグマル | spirit | Main 1(0)：デッキ上2オープン好きな順でデッキ上（Q6184・Q6183） | 手元：相手の効果で自ライフ減るとき破棄でライフ減らない | 段4待ち／不明（他節：手元から破棄して相手効果のライフ減少を防ぐ器が無い） |
| BS38-RV019 | 黒獣王ケフェウス | spirit | Fl 4(青2緑1)：デッキ上3オープン、異魔神ブレイヴ全無償召喚可、残り破棄（Q6186・Q6187） | Lv2自ア：自分の合体スピ全を最高Lv扱い | 今書ける（`handActivated`, `sequence`, `revealOpen`, `moveCards`, `settleDerived`, `redirectUsedMagic` / `levelAs`。※系統「異魔神」参照のみで左右合体は使わない） |
| BS38-X01 | 白庚皇エクスパルド | spirit | Fl 4(赤2白1)：シンボル2以上相手スピ/アル1破壊＆1ドロー、神皇自スピいれば手元置かず無償召喚可（Q6152） | Lv2-3 Fl『お互いのアタックステップ』：手札2破棄でBP15000以下相手スピ/アル1破壊 | 今書ける（`handActivated`, `sequence`, `destroy`, `draw`, `settleDerived`, `if`, `chooseActionMode`, `redirectUsedMagic` / `activated`, `pay`, `discard`, `destroy`） |
| BS38-XX02 | 黄の起源龍デルフィニュート | spirit | なし（参照のみ） | 召喚時：手札スピ/マジ3枚まで手元＆ドロー→それらの【アクセル】全無償発揮可／【封印中】Lv3完全耐性 | 段1待ち（他節：【封印中】が要る。召喚時の【アクセル】無償発揮も段4） |
| BS39-036 | 果物女王マンゴスティナ | spirit | Fl 3(2)：相手スピ1BP-3000、BP0破壊（Q6254） | 自メイン：SC載り中【増食】召喚時ボイド1 | 段4待ち／不明（他節：【増食】が要る） |
| BS39-039 | 庚の猿王ヴァーリン | spirit | Fl 4(3)：手元スピ1回収、黄なら相手スピ1バウンス（Q6256） | 【封印時】Lv2-3自ア：自分の【アクセル】効果発揮後黄シンボル+1 | 段1待ち（他節：【封印時】が要る。アクセル側の手元回収・【アクセル】発揮後誘発も段4） |
| BS39-065 | No.41 サポートセレブレーション | nexus | なし（参照のみ） | 相手ア：合体スピアタック時1ドロー1破棄／【封印時】Lv2お互いのアタックステップ：【強奪】で相手スピの【アクセル】発揮可 | 段1待ち（Lv2：【封印時】が要る。【強奪】も段4） |
| BS39-RV007 | コンパス・ミンゴ | spirit | Fl 4(2)：相手スピ/アル1疲労（Q6323） | 召喚時：ボイド1→リザーブ | 今書ける（`handActivated`, `sequence`, `exhaust`, `settleDerived`, `redirectUsedMagic` / `triggered`, `placeCores`） |
| BS39-RV017 | 妖精神官アンドロメダ | spirit | Fl 4(2)：トラッシュ黄カード1回収（Q6333） | 【トリガーカウンター】：召喚＆黄ヒット時ガード＆回収 | 段4待ち／不明（他節：スピリットの【トリガーカウンター】の器が無い） |
| BS39-RV018 | 天使コーマ | spirit | Fl 7(2)：相手スピ/アル全アタック・ブロック不可（Q6334） | Lv2-3：【聖命】 | 今書ける（`handActivated`, `sequence`, `timedEffect`, `cantAttack`, `cantBlock`, `settleDerived`, `redirectUsedMagic` / `keyword`） |
| BS39-RV021 | 人馬巨人トロイデス | spirit | Fl 5(3)：コスト3以下相手スピ/アル3体まで破壊、1体につき相手デッキ3破棄（Q6337・Q6338・Q6339） | 手元：このカードのシンボルをフィールドにあるものとして扱う | 段4待ち／不明（他節：手元のカードのシンボルをフィールド扱いする器が無い） |
| BS39-RV022 | 巨人猟兵オライオン | spirit | なし（参照のみ） | 召喚時：相手デッキ12破棄／Lv2：手元青【アクセル】スピ2枚につき青シンボル+1 | 段4待ち／不明（Lv2：`AuraCounter` に手元【アクセル】スピリット枚数が無い） |
| BS39-X05 | 美食の妖精神エクレア・シフォン | spirit | Fl 8(4)：相手スピ/アル全BP-13000、BP0全破壊、破壊したスピ1体につき1ドロー（Q6296・Q6297） | Lv2お互いのアタックステップ：手札マジック/【アクセル】無償使用可 | 段4待ち／不明（Lv2：`magicFreeGrant` に手札【アクセル】無償使用が無い） |
| BSC28-030 | ［歌姫戦姫］シエラ・ムルセーヌ | spirit | Fl 6(2)：コア2以下相手スピ全手札戻し（Q12056） | 【チーム：トワイライトゴシック】同じチームの【フレンド】でオープン時手札 | 段4待ち／不明（他節：【フレンド】が要る） |
| BSC28-033 | ［学園制服］ダイヤ・ルーン | spirit | Fl 4(2)：トラッシュ【歌】マジック1回収（Q12060） | 【チーム：プリティアニマルズ/トワイライトゴシック】同じチームの【フレンド】でオープン時手札 | 段4待ち／不明（他節：【フレンド】が要る） |
| BSC28-046 | ［学園制服］イエロー・マーリン | spirit | Main 3(2)：デッキ上3オープン、衣装スピ1回収、残りデッキ上（Q12074） | 【チーム：レジェンドール】自分の【フレンド】でオープン時手札 | 段4待ち／不明（他節：【フレンド】が要る） |
| BSC29-001 | 丁未機グロリアス・ラクーン | spirit | Main 4(2)：デッキ上3オープン可、異魔神ブレイヴ1と神皇/十冠スピ1回収、残り破棄（Q12095） | 召喚時：手元から召喚したとき手札の異魔神ブレイヴ1無償召喚可 | 今書ける（`handActivated`, `sequence`, `revealOpen`, `moveCards`, `settleDerived`, `redirectUsedMagic` / `triggered`, `if`, `summon`。※系統「異魔神」参照のみ） |
| BSC29-002 | 庚申師オンコット・マーリン | spirit | Main 4(2)：デッキ上3オープン可、異魔神ブレイヴ1と神皇/十冠スピ1回収、残り破棄（Q12099） | 召喚時：手元から召喚したとき手札の異魔神ブレイヴ1無償召喚可 | 今書ける（`handActivated`, `sequence`, `revealOpen`, `moveCards`, `settleDerived`, `redirectUsedMagic` / `triggered`, `if`, `summon`。※系統「異魔神」参照のみ） |
| BSC29-003 | 癸亥坊カラミティ・ウリ | spirit | Main 4(2)：デッキ上3オープン可、異魔神ブレイヴ1と神皇/十冠スピ1回収、残り破棄（Q12103） | 召喚時：手元から召喚したとき手札の異魔神ブレイヴ1無償召喚可 | 今書ける（`handActivated`, `sequence`, `revealOpen`, `moveCards`, `settleDerived`, `redirectUsedMagic` / `triggered`, `if`, `summon`。※系統「異魔神」参照のみ） |
| LM16-01 | 甲寅獣リボル・コレオン | spirit | Main 4(2)：デッキ上3オープン可、異魔神ブレイヴ1と神皇/十冠スピ1回収、残り破棄 | 召喚時：手元から召喚したとき手札の異魔神ブレイヴ1無償召喚可 | 今書ける（`handActivated`, `sequence`, `revealOpen`, `moveCards`, `settleDerived`, `redirectUsedMagic` / `triggered`, `if`, `summon`。※系統「異魔神」参照のみ） |
| LM16-02 | 壬辰竜ウロヴォドラ | spirit | Main 4(2)：デッキ上3オープン可、異魔神ブレイヴ1と神皇/十冠スピ1回収、残り破棄 | 召喚時：手元から召喚したとき手札の異魔神ブレイヴ1無償召喚可 | 今書ける（`handActivated`, `sequence`, `revealOpen`, `moveCards`, `settleDerived`, `redirectUsedMagic` / `triggered`, `if`, `summon`。※系統「異魔神」参照のみ） |
| LM16-03 | 辛酉鳥ゲイル・チキンナイト | spirit | Main 4(2)：デッキ上3オープン可、異魔神ブレイヴ1と神皇/十冠スピ1回収、残り破棄 | 召喚時：手元から召喚したとき手札の異魔神ブレイヴ1無償召喚可 | 今書ける（`handActivated`, `sequence`, `revealOpen`, `moveCards`, `settleDerived`, `redirectUsedMagic` / `triggered`, `if`, `summon`。※系統「異魔神」参照のみ） |
