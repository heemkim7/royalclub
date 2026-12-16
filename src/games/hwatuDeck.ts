export type HwatuKind = 'gwang' | 'animal' | 'ribbon' | 'pi' | 'ssangpi';
export type RibbonType = 'hong' | 'cheong' | 'cho' | 'bi';

export interface HwatuCard {
  id: string;
  month: number; // 1..12
  slot: 0 | 1 | 2 | 3; // 0..3 within month
  kind: HwatuKind;
  ribbonType?: RibbonType;
  isGodori?: boolean;
  isBikwang?: boolean;
  canBeSsangpi?: boolean; // 9월 국화 열끗
  titleKo: string;
  seotdaKind?: 'gwang' | 'yeol' | 'ddi'; // For 20-card Seotda identification
}

export function createHwatuDeck(): HwatuCard[] {
  const deck: HwatuCard[] = [
    // 1월 송학
    { id: '01-0', month: 1, slot: 0, kind: 'gwang', titleKo: '송학 광', seotdaKind: 'gwang' },
    { id: '01-1', month: 1, slot: 1, kind: 'ribbon', ribbonType: 'hong', titleKo: '송학 홍단', seotdaKind: 'ddi' },
    { id: '01-2', month: 1, slot: 2, kind: 'pi', titleKo: '송학 피' },
    { id: '01-3', month: 1, slot: 3, kind: 'pi', titleKo: '송학 피' },

    // 2월 매조
    { id: '02-0', month: 2, slot: 0, kind: 'animal', isGodori: true, titleKo: '매조 고도리', seotdaKind: 'yeol' },
    { id: '02-1', month: 2, slot: 1, kind: 'ribbon', ribbonType: 'hong', titleKo: '매조 홍단', seotdaKind: 'ddi' },
    { id: '02-2', month: 2, slot: 2, kind: 'pi', titleKo: '매조 피' },
    { id: '02-3', month: 2, slot: 3, kind: 'pi', titleKo: '매조 피' },

    // 3월 벚꽃
    { id: '03-0', month: 3, slot: 0, kind: 'gwang', titleKo: '벚꽃 광', seotdaKind: 'gwang' },
    { id: '03-1', month: 3, slot: 1, kind: 'ribbon', ribbonType: 'hong', titleKo: '벚꽃 홍단', seotdaKind: 'ddi' },
    { id: '03-2', month: 3, slot: 2, kind: 'pi', titleKo: '벚꽃 피' },
    { id: '03-3', month: 3, slot: 3, kind: 'pi', titleKo: '벚꽃 피' },

    // 4월 흑싸리
    { id: '04-0', month: 4, slot: 0, kind: 'animal', isGodori: true, titleKo: '흑싸리 고도리', seotdaKind: 'yeol' },
    { id: '04-1', month: 4, slot: 1, kind: 'ribbon', ribbonType: 'cho', titleKo: '흑싸리 초단', seotdaKind: 'ddi' },
    { id: '04-2', month: 4, slot: 2, kind: 'pi', titleKo: '흑싸리 피' },
    { id: '04-3', month: 4, slot: 3, kind: 'pi', titleKo: '흑싸리 피' },

    // 5월 난초
    { id: '05-0', month: 5, slot: 0, kind: 'animal', titleKo: '난초 열끗', seotdaKind: 'yeol' },
    { id: '05-1', month: 5, slot: 1, kind: 'ribbon', ribbonType: 'cho', titleKo: '난초 초단', seotdaKind: 'ddi' },
    { id: '05-2', month: 5, slot: 2, kind: 'pi', titleKo: '난초 피' },
    { id: '05-3', month: 5, slot: 3, kind: 'pi', titleKo: '난초 피' },

    // 6월 모란
    { id: '06-0', month: 6, slot: 0, kind: 'animal', titleKo: '모란 나비', seotdaKind: 'yeol' },
    { id: '06-1', month: 6, slot: 1, kind: 'ribbon', ribbonType: 'cheong', titleKo: '모란 청단', seotdaKind: 'ddi' },
    { id: '06-2', month: 6, slot: 2, kind: 'pi', titleKo: '모란 피' },
    { id: '06-3', month: 6, slot: 3, kind: 'pi', titleKo: '모란 피' },

    // 7월 홍싸리
    { id: '07-0', month: 7, slot: 0, kind: 'animal', titleKo: '홍싸리 멧돼지', seotdaKind: 'yeol' },
    { id: '07-1', month: 7, slot: 1, kind: 'ribbon', ribbonType: 'cho', titleKo: '홍싸리 초단', seotdaKind: 'ddi' },
    { id: '07-2', month: 7, slot: 2, kind: 'pi', titleKo: '홍싸리 피' },
    { id: '07-3', month: 7, slot: 3, kind: 'pi', titleKo: '홍싸리 피' },

    // 8월 공산
    { id: '08-0', month: 8, slot: 0, kind: 'gwang', titleKo: '공산 달광', seotdaKind: 'gwang' },
    { id: '08-1', month: 8, slot: 1, kind: 'animal', isGodori: true, titleKo: '공산 고도리', seotdaKind: 'yeol' },
    { id: '08-2', month: 8, slot: 2, kind: 'pi', titleKo: '공산 피' },
    { id: '08-3', month: 8, slot: 3, kind: 'pi', titleKo: '공산 피' },

    // 9월 국화
    { id: '09-0', month: 9, slot: 0, kind: 'animal', canBeSsangpi: true, titleKo: '국화 쌍피/열끗', seotdaKind: 'yeol' },
    { id: '09-1', month: 9, slot: 1, kind: 'ribbon', ribbonType: 'cheong', titleKo: '국화 청단', seotdaKind: 'ddi' },
    { id: '09-2', month: 9, slot: 2, kind: 'pi', titleKo: '국화 피' },
    { id: '09-3', month: 9, slot: 3, kind: 'pi', titleKo: '국화 피' },

    // 10월 단풍
    { id: '10-0', month: 10, slot: 0, kind: 'animal', titleKo: '단풍 사슴', seotdaKind: 'yeol' },
    { id: '10-1', month: 10, slot: 1, kind: 'ribbon', ribbonType: 'cheong', titleKo: '단풍 청단', seotdaKind: 'ddi' },
    { id: '10-2', month: 10, slot: 2, kind: 'pi', titleKo: '단풍 피' },
    { id: '10-3', month: 10, slot: 3, kind: 'pi', titleKo: '단풍 피' },

    // 11월 오동
    { id: '11-0', month: 11, slot: 0, kind: 'gwang', titleKo: '오동 광' },
    { id: '11-1', month: 11, slot: 1, kind: 'ssangpi', titleKo: '오동 쌍피' },
    { id: '11-2', month: 11, slot: 2, kind: 'pi', titleKo: '오동 피' },
    { id: '11-3', month: 11, slot: 3, kind: 'pi', titleKo: '오동 피' },

    // 12월 비
    { id: '12-0', month: 12, slot: 0, kind: 'gwang', isBikwang: true, titleKo: '비 광' },
    { id: '12-1', month: 12, slot: 1, kind: 'animal', titleKo: '비 제비' },
    { id: '12-2', month: 12, slot: 2, kind: 'ribbon', ribbonType: 'bi', titleKo: '비 띠' },
    { id: '12-3', month: 12, slot: 3, kind: 'ssangpi', titleKo: '비 쌍피' },
  ];
  return deck;
}

export function createSeotdaDeck(): HwatuCard[] {
  return createHwatuDeck().filter((c) => c.month >= 1 && c.month <= 10 && (c.slot === 0 || c.slot === 1));
}

export function shuffleHwatu(
  cards: HwatuCard[],
  randomInt?: (maxExclusive: number) => number
): HwatuCard[] {
  const copy = cards.map((c) => ({ ...c }));
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt ? randomInt(i + 1) : Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}
