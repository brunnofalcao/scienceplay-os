/* Golden · Customer Success · tema escolhido antes da primeira pintura, para a tela não piscar. */
(function () {
  try {
    var t = localStorage.getItem('gcs-tema');
    if (t === 'claro' || t === 'escuro') document.documentElement.dataset.tema = t;
  } catch (e) {
    /* sem armazenamento, vale o tema escuro */
  }
})();
