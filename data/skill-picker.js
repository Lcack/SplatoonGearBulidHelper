/* 统一技能选择悬浮窗：支持多行 + 分区竖线 + 连续点选 */
(function () {
  function esc2(x) {
    return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function skillName(id) {
    if (!id || id === 'Unknown') return 'Unknown';
    if (window.I18N && I18N.skill(id)) return I18N.skill(id);
    var s = window.GAME_DATA && GAME_DATA.skills[id];
    return s ? (s.short || s.name || id) : id;
  }
  function icon(id) {
    var key = (window.GAME_DATA && GAME_DATA.skills[id]) ? id : 'Unknown';
    return '<img src="' + assetUrl('skill', key + '.png') + '">';
  }

  /* rows: [[id,...],[id,...]]  分行；groups: 每行内的分区（用竖线隔开）
     opts.onPick(id, index) 连续点选时 index 递增，由调用方决定写入哪个槽 */
  window.SKILL_PICKER = {
    skillName: skillName,
    open: function (cfg) {
      var old = document.getElementById('skillPickOverlay');
      if (old) old.remove();
      var overlay = document.createElement('div');
      overlay.className = 'rawmodal';
      overlay.id = 'skillPickOverlay';

      var rowsHtml = (cfg.rows || []).map(function (row, ri) {
        var groups = row.groups || [{ ids: row.ids || row }];
        var cells = groups.map(function (g, gi) {
          return '<div class="sp-group">' + (g.ids || []).map(function (id) {
            return '<button class="sp-cell" data-sp="' + esc2(id) + '" title="' + esc2(skillName(id)) + '">' +
              icon(id) + '</button>';
          }).join('') + '</div>';
        }).join('<span class="sp-div"></span>');
        return '<div class="sp-row">' + cells + '</div>';
      }).join('');

      var extra = '';
      if (cfg.extraHtml) extra = cfg.extraHtml;

      overlay.innerHTML = '<div class="rawbox sp-box">' +
        '<div class="rawhead"><b>' + esc2(cfg.title || '选择技能') + '</b>' +
        '<button class="ghost" id="spClose" style="margin-left:auto">关闭</button></div>' +
        '<div class="sp-body">' + rowsHtml + extra + '</div></div>';
      document.body.appendChild(overlay);

      function close() { overlay.remove(); }
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay || e.target.id === 'spClose') close();
        var b = e.target.closest && e.target.closest('.sp-cell');
        if (b) {
          var id = b.dataset.sp;
          if (cfg.multi) {
            b.classList.toggle('on');
            if (cfg.onPick) cfg.onPick(id);
          } else {
            if (cfg.onPick) cfg.onPick(id);
            if (!cfg.keepOpen) close();
          }
        }
      });
      return overlay;
    }
  };
})();
