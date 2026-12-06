/* Seviyeler (çayırlar). Her seviye: veri, küme sayısı K, ABC'nin FE bütçesi ve robot (k-means) için tuzak başlangıcı. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.LEVELS = factory(root.Engine, root.DATA);
}(typeof self !== 'undefined' ? self : this, function (Engine, DATA) {
  'use strict';
  return [
    {
      id: 'l1', name: 'İlk Kovanlar', K: 2, maxFE: 3000,
      make: function () {
        return Engine.blobs([{ x: 0, y: 0, sd: 1.0, n: 40 }, { x: 8, y: 3, sd: 1.0, n: 40 }], 11);
      },
      trap: null, // iki ayrık küme: k-means için tuzak yok, robot da bulur
      blurb: '2 kovan, 80 çiçek'
    },
    {
      id: 'l2', name: 'Üç Tarla', K: 3, maxFE: 6000,
      make: function () { return Engine.makePoints(DATA.TRAP); },
      // sunumdaki kötü başlangıç: k-means 6 adımda local minimum'da durur (SSE 2122,5)
      trap: [-3, 0, 3, 0, 6, 3],
      blurb: '3 kovan, 300 çiçek · sunumdaki veri'
    },
    {
      id: 'l3', name: 'Dört Köşe', K: 4, maxFE: 10000,
      make: function () {
        return Engine.blobs([
          { x: 0, y: 0, sd: 0.9, n: 45 }, { x: 9, y: 0, sd: 0.9, n: 45 },
          { x: 0, y: 6, sd: 0.9, n: 45 }, { x: 9, y: 6, sd: 0.9, n: 45 }
        ], 23);
      },
      trap: [-0.7, 0, 0.7, 0, 0, 6, 9, 3],
      blurb: '4 kovan, 180 çiçek'
    },
    {
      id: 'l4', name: 'Büyük ve Küçükler', K: 3, maxFE: 6000,
      make: function () {
        return Engine.blobs([
          { x: 0, y: 0, sd: 1.5, n: 120 },
          { x: 8, y: 3.8, sd: 0.5, n: 30 }, { x: 8, y: -3.8, sd: 0.5, n: 30 }
        ], 5);
      },
      trap: [-1.2, 0, 1.2, 0, 8, 0],
      blurb: '3 kovan, 180 çiçek · biri kalabalık'
    },
    {
      id: 'l5', name: 'Iris Bahçesi', K: 3, maxFE: 6000, iris: true,
      make: function () { return Engine.makePoints(DATA.IRIS); },
      trap: [1.5, 0.4, 4.7, 1.4, 1.6, 0.2],
      blurb: '3 kovan, 150 gerçek Iris çiçeği'
    }
  ];
}));
