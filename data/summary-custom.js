/* 装备汇总：自定义/编辑技能组合行（叠加在自动分类结果上） */
(function () {
  var KEY = 'splat3_summary_custom';

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return { override: {}, custom: {} };
      var d = JSON.parse(raw);
      return {
        override: d.override || {},
        custom: d.custom || {}
      };
    } catch (e) { return { override: {}, custom: {} }; }
  }
  function save(d) {
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {}
  }

  window.SUMMARY_CUSTOM = {
    load: load,
    save: save,
    /* 取某分组的自定义行 */
    customRows: function (kind) { return (load().custom[kind] || []).slice(); },
    /* 取某分组的覆盖表 */
    overrides: function (kind) { return load().override[kind] || {}; },
    addRow: function (kind, row) {
      var d = load();
      (d.custom[kind] = d.custom[kind] || []).push(row);
      save(d);
    },
    setOverride: function (kind, key, row) {
      var d = load();
      (d.override[kind] = d.override[kind] || {})[key] = row;
      save(d);
    },
    removeOverride: function (kind, key) {
      var d = load();
      if (d.override[kind]) delete d.override[kind][key];
      save(d);
    },
    removeCustom: function (kind, idx) {
      var d = load();
      if (d.custom[kind]) d.custom[kind].splice(idx, 1);
      save(d);
    }
  };
})();
