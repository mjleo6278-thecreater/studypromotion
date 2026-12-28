// 덱 폴더 (v4.7): 짧은 이름, 묶기 제안, 폴더 고르기, 목록 그리기, 링크 folder=
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const F = require('../js/folders.js');
const CardLink = require('../js/cardlink.js');
const { normalize } = require('../js/store.js');

const deck = (id, name, folderId) => Object.assign({ id, name, createdAt: 1 }, folderId ? { folderId } : {});
const NAMES = [
  '영어II 중간 선지 어휘', '심화영어작문II 중간 선지 어휘', '수특 5·6강 어휘', '수특 7·8강 어휘', '수특 Mini Test 1 어휘',
  '심화영어작문II 기말 1쪽 낱말 001~039', '심화영어작문II 기말 2쪽 낱말', '스페인어 표현 1 F·G·H', '스페인어 표현 2 I·J', '스페인어 표현 3 L',
  '함수 넓이 공식', '단어',
];
const sample = () => ({ decks: NAMES.map((n, i) => deck('d' + i, n)), folders: [], cards: [], settings: {} });

test('짧은 이름: 폴더 이름과 띄어쓰기로 이어진 앞부분만 뺀다', () => {
  assert.strictEqual(F.shortName('스페인어 표현 1 F·G·H', '스페인어 표현'), '1 F·G·H');
  assert.strictEqual(F.shortName('수특 Mini Test 1 어휘', '수특'), 'Mini Test 1 어휘');
  assert.strictEqual(F.shortName('수특영어 1', '수특'), '수특영어 1', '낱말 중간에서 끊지 않음');
  assert.strictEqual(F.shortName('수특', '수특'), '수특', '남는 글자가 없으면 그대로');
  assert.strictEqual(F.shortName('영어 · Day 1', '영어'), 'Day 1', '가운뎃점 같은 이음표도 뺌');
  assert.strictEqual(F.shortName('Spanish verbs', 'spanish'), 'verbs', '대소문자 무시');
  assert.strictEqual(F.shortName('영단어 Day 1', '스페인어'), '영단어 Day 1', '다른 폴더 이름이면 그대로');
});

test('묶기 제안: 첫 낱말이 같은 덱이 3개 이상이면 같은 앞부분을 폴더 이름으로', () => {
  const s = F.suggest(sample());
  assert.deepStrictEqual(s.map((x) => [x.name, x.deckIds.length]), [['심화영어작문II', 3], ['수특', 3], ['스페인어 표현', 3]]);
  assert.ok(s.every((x) => x.folderId === null));
  // 둘뿐이면 묻지 않는다
  const st = sample();
  st.decks = st.decks.filter((d) => d.id !== 'd9');
  assert.ok(!F.suggest(st).some((x) => x.name === '스페인어 표현'));
});

test('묶기 제안: 이미 폴더에 든 덱은 빼고, 안 묶기로 한 이름은 다시 묻지 않고, 같은 이름 폴더가 있으면 거기로', () => {
  const st = sample();
  st.folders = [{ id: 'f1', name: '수특' }];
  st.decks.find((d) => d.id === 'd2').folderId = 'f1';
  st.settings.folderSkip = ['심화영어작문II'];
  const s = F.suggest(st);
  assert.deepStrictEqual(s.map((x) => x.name), ['스페인어 표현'], '수특은 둘만 남아 빠지고, 심화영어작문II는 안 묶기로 함');
  st.decks.push(deck('x1', '수특 9강 어휘'));
  const s2 = F.suggest(st);
  const su = s2.find((x) => x.name === '수특');
  assert.ok(su && su.folderId === 'f1' && su.deckIds.length === 3, '같은 이름 폴더가 있으면 그 폴더에 넣자고 함');
});

test('폴더 고르기: 새 덱 이름이 폴더 이름으로 시작하면 그 폴더 (가장 긴 이름)', () => {
  const st = { folders: [{ id: 'a', name: '스페인어' }, { id: 'b', name: '스페인어 표현' }], decks: [] };
  assert.strictEqual(F.guess(st, '스페인어 표현 10 Q').id, 'b');
  assert.strictEqual(F.guess(st, '스페인어 동사').id, 'a');
  assert.strictEqual(F.guess(st, '영어 단어'), null);
});

test('폴더별 나누기: 없는 폴더를 가리키는 덱은 폴더 밖', () => {
  const st = { folders: [{ id: 'a', name: 'A' }], decks: [deck('1', 'x', 'a'), deck('2', 'y', 'gone'), deck('3', 'z')] };
  const g = F.group(st);
  assert.deepStrictEqual(g.folders.map((x) => x.decks.map((d) => d.id)), [['1']]);
  assert.deepStrictEqual(g.loose.map((d) => d.id), ['2', '3']);
  assert.deepStrictEqual(F.sections(st).map((x) => [x.f && x.f.id, x.decks.length]), [['a', 1], [null, 2]]);
});

test('목록 그리기: 폴더가 없으면 지금과 같고, 있으면 폴더 줄 · 펼친 폴더 · 폴더 밖', () => {
  const o = { t: 10, esc: (s) => String(s), ic: (n) => `<i:${n}>`, isDue: (c, t) => c.due <= t, open: new Set(), sel: null };
  const st = { folders: [], decks: [deck('1', '스페인어 표현 1 F'), deck('2', '단어')], cards: [{ deckId: '1', due: 5 }, { deckId: '1', due: 50 }] };
  let h = F.listHTML(st, o);
  assert.ok(!/fd-folder|fd-loose/.test(h) && /data-deck="1"/.test(h) && /카드 2장/.test(h) && /복습 1장/.test(h));
  st.folders = [{ id: 'f', name: '스페인어 표현' }];
  st.decks[0].folderId = 'f';
  h = F.listHTML(st, o);
  assert.ok(/data-folder="f"/.test(h) && /aria-expanded="false"/.test(h) && !/data-deck="1"/.test(h), '접힌 폴더 안 덱은 안 보임');
  assert.ok(/폴더 밖/.test(h) && /data-deck="2"/.test(h));
  o.open = new Set(['f']);
  h = F.listHTML(st, o);
  assert.ok(/data-deck="1"/.test(h) && /<div class="deck-name">1 F<\/div>/.test(h), '펼치면 짧은 이름으로 보임');
  assert.ok(/data-fd-new="f"/.test(h) && /data-fd-menu="f"/.test(h));
  assert.ok(/data-fd-study="f"[^>]*>.*폴더째 복습 1장/.test(h) && !/data-fd-study="f" disabled/.test(h), '펼친 폴더 맨 위에 폴더째 복습 (오늘 카드 수)');
  st.cards[0].due = 50;
  assert.ok(/data-fd-study="f" disabled/.test(F.listHTML(st, o)), '오늘 카드가 없으면 누를 수 없음');
  st.cards[0].due = 5;
  o.sel = new Set(['2']);
  h = F.listHTML(st, o);
  assert.ok(/data-sel-deck="1"/.test(h) && /data-sel-deck="2"[^>]*aria-checked="true"/.test(h) && !/data-deck=/.test(h), '정리 중에는 체크 칸 (덱이 열리지 않음)');
  assert.strictEqual(F.listHTML({ folders: [], decks: [], cards: [] }, Object.assign({}, o, { sel: null })), '<li class="empty">덱이 없어요. 아래에서 첫 덱을 만들어 보세요.</li>');
});

test('폴더째 복습: 폴더 안 모든 덱의 오늘 카드만, 섞기 / 덱 순서대로', () => {
  const st = {
    folders: [{ id: 'f', name: '스페인어 표현' }, { id: 'g', name: '빈 폴더' }],
    decks: [deck('a', '스페인어 표현 1', 'f'), deck('x', '단어'), deck('b', '스페인어 표현 2', 'f')],
    cards: [
      { id: 'a1', deckId: 'a', due: 1 }, { id: 'a2', deckId: 'a', due: 99 }, { id: 'a3', deckId: 'a', due: 2 },
      { id: 'x1', deckId: 'x', due: 1 }, { id: 'b1', deckId: 'b', due: 3 }, { id: 'b2', deckId: 'b', due: 4 },
    ],
  };
  const isDue = (c, t) => c.due <= t;
  const mix = F.studyQueue(st, 'f', 10, isDue, 'mix');
  assert.deepStrictEqual([...mix].sort(), ['a1', 'a3', 'b1', 'b2'], '내일 카드(a2)·폴더 밖 덱(x1)은 빠짐');
  // 늘 마지막 자리와 바꾸는 rand → 덱이 섞여 나옴
  assert.deepStrictEqual(F.studyQueue(st, 'f', 10, isDue, 'mix', () => 0), ['a3', 'b1', 'b2', 'a1']);
  const byDeck = F.studyQueue(st, 'f', 10, isDue, 'deck', () => 0);
  assert.deepStrictEqual(byDeck.map((id) => id[0]), ['a', 'a', 'b', 'b'], '덱 순서대로 (덱 안에서만 섞기)');
  assert.deepStrictEqual(F.studyQueue(st, 'g', 10, isDue, 'mix'), [], '덱 없는 폴더');
  assert.deepStrictEqual(F.studyQueue(st, 'nope', 10, isDue, 'mix'), [], '없는 폴더');
});

test('저장 형식: folders 기본값, 옛 기록도 읽고 모르는 덱 칸(folderId)은 그대로', () => {
  assert.deepStrictEqual(normalize({ tasks: [] }).folders, []);
  const st = normalize({ decks: [{ id: 'a', name: 'x', folderId: 'f' }], folders: [{ id: 'f', name: '폴더' }] });
  assert.strictEqual(st.decks[0].folderId, 'f');
  assert.strictEqual(st.folders[0].name, '폴더');
  assert.deepStrictEqual(normalize({ folders: 'bad' }).folders, []);
});

test('링크 folder=: 읽기·만들기 (없으면 folder 칸도 없음)', async () => {
  const r = await CardLink.read('#cards&folder=스페인어+표현&deck=스페인어+표현+1&c=hola~안녕');
  assert.strictEqual(r.folder, '스페인어 표현');
  assert.strictEqual(r.deck, '스페인어 표현 1');
  assert.ok(!('folder' in (await CardLink.read('#cards&deck=x&c=a~b'))));
  const url = CardLink.build({ folder: '영어 (기말)', deck: 'PART 1', cards: [['a', 'b']] }, 'https://x/');
  assert.strictEqual(url, 'https://x/#cards&folder=영어+%28기말%29&deck=PART+1&c=a~b');
  assert.strictEqual((await CardLink.read(url.split('/').pop())).folder, '영어 (기말)');
  const long = await CardLink.read('#cards&folder=' + 'ㄱ'.repeat(50) + '&c=a~b');
  assert.strictEqual(long.folder.length, 30, '폴더 이름은 30자까지');
  if (typeof CompressionStream !== 'undefined') {
    const z = await CardLink.buildZip({ folder: '폴더', deck: '덱', cards: [['a', 'b']] }, 'https://x/');
    const back = await CardLink.read(z.split('/').pop());
    assert.strictEqual(back.folder, '폴더');
  }
});

test('도구: tools/card_link.py --folder가 앱과 같은 링크를 만든다', (t) => {
  const input = 'hola\t안녕\ncomer (v.)\t먹다\n';
  let out;
  try {
    out = execFileSync('python3', [path.join(__dirname, '..', 'tools', 'card_link.py'), '--folder', '스페인어 표현', '--deck', '스페인어 표현 1', '--base', 'https://x/'], { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }).trim();
  } catch (e) {
    if (e.code === 'ENOENT') return t.skip('python3 없음');
    throw e;
  }
  assert.strictEqual(out, CardLink.build({ folder: '스페인어 표현', deck: '스페인어 표현 1', cards: [['hola', '안녕'], ['comer (v.)', '먹다']] }, 'https://x/'));
});

test('끝낸 덱(5.6): 오늘 복습할 카드·폴더째 복습·묶기 제안에서 빠지고 목록 맨 아래에 모인다', () => {
  const due = () => true, card = (id, deckId) => ({ id, deckId });
  const st = {
    folders: [{ id: 'f', name: '영어' }, { id: 'g', name: '끝난 폴더' }, { id: 'e', name: '빈 폴더' }], settings: {},
    decks: [deck('a', '영어 1', 'f'), Object.assign(deck('b', '영어 2', 'f'), { doneAt: 5 }), Object.assign(deck('c', '옛 단어', 'g'), { doneAt: 5 }), deck('d', '단어')],
    cards: [card('a1', 'a'), card('b1', 'b'), card('c1', 'c'), card('d1', 'd')],
  };
  assert.deepStrictEqual(F.dueCards(st, 0, due).map((c) => c.id), ['a1', 'd1']);
  assert.deepStrictEqual(F.studyQueue(st, 'f', 0, due, 'deck'), ['a1']);
  assert.deepStrictEqual(F.studyQueue(st, 'g', 0, due, 'deck'), []);
  const o = { t: 0, esc: String, ic: () => '', isDue: due, open: new Set(['f']), sel: null };
  let h = F.listHTML(st, o);
  assert.ok(/끝낸 덱 2개/.test(h) && !/data-deck="b"|data-deck="c"|끝난 폴더/.test(h) && /빈 폴더/.test(h) && /덱 1개 · 카드 1장/.test(h));
  h = F.listHTML(st, Object.assign({}, o, { doneOpen: true }));
  assert.ok(/data-deck="b"/.test(h) && /data-deck="c"/.test(h));
  h = F.listHTML(st, Object.assign({}, o, { sel: new Set() }));
  assert.ok(!/data-sel-deck="b"/.test(h) && /data-sel-deck="a"/.test(h), '정리에는 복습 중인 덱만');
  assert.strictEqual(normalize(st).decks[1].doneAt, 5, '저장본을 읽어도 남는다');
  const s2 = { decks: ['1', '2', '3'].map((n) => Object.assign(deck(n, '수특 ' + n), n === '3' ? { doneAt: 1 } : {})), folders: [], cards: [], settings: {} };
  assert.deepStrictEqual(F.suggest(s2), []);
});
