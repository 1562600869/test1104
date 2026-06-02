(function () {
  var STORAGE_KEY = 'minimal_kb_notes';
  var notes = [];
  var activeTag = null;
  var searchKeyword = '';

  var form = document.getElementById('note-form');
  var inputTitle = document.getElementById('input-title');
  var inputContent = document.getElementById('input-content');
  var inputTags = document.getElementById('input-tags');
  var noteList = document.getElementById('note-list');
  var emptyTip = document.getElementById('empty-tip');
  var inputSearch = document.getElementById('input-search');
  var activeTagBar = document.getElementById('active-tag');
  var activeTagName = document.getElementById('active-tag-name');
  var btnClearFilter = document.getElementById('btn-clear-filter');
  var btnExport = document.getElementById('btn-export');
  var canvas = document.getElementById('tag-cloud');
  var ctx = canvas.getContext('2d');
  var editingId = null;

  function loadNotes() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      notes = raw ? JSON.parse(raw) : [];
    } catch (e) {
      notes = [];
    }
  }

  function saveNotes() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  }

  function parseTags(str) {
    if (!str) return [];
    return str.split(/[,，]/).map(function (t) { return t.trim(); }).filter(Boolean);
  }

  function formatTime(ts) {
    var d = new Date(ts);
    var pad = function (n) { return n < 10 ? '0' + n : n; };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function escapeHtml(s) {
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(s));
    return div.innerHTML;
  }

  function highlightText(text, keyword) {
    if (!keyword) return escapeHtml(text);
    var escaped = escapeHtml(text);
    var kw = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    var re = new RegExp('(' + kw + ')', 'gi');
    return escaped.replace(re, '<span class="highlight">$1</span>');
  }

  function getFilteredNotes() {
    var list = notes.slice();
    if (activeTag) {
      list = list.filter(function (n) {
        return n.tags.indexOf(activeTag) !== -1;
      });
    }
    if (searchKeyword) {
      var kw = searchKeyword.toLowerCase();
      list = list.filter(function (n) {
        return n.title.toLowerCase().indexOf(kw) !== -1 ||
          n.content.toLowerCase().indexOf(kw) !== -1;
      });
    }
    list.sort(function (a, b) { return b.createdAt - a.createdAt; });
    return list;
  }

  function renderList() {
    var filtered = getFilteredNotes();
    noteList.innerHTML = '';
    if (filtered.length === 0) {
      emptyTip.style.display = 'block';
      return;
    }
    emptyTip.style.display = 'none';
    filtered.forEach(function (note) {
      var card = document.createElement('div');
      card.className = 'note-card';

      var titleEl = document.createElement('div');
      titleEl.className = 'note-title';
      titleEl.innerHTML = highlightText(note.title, searchKeyword);

      var contentEl = document.createElement('div');
      contentEl.className = 'note-content';
      contentEl.innerHTML = highlightText(note.content, searchKeyword);

      var metaEl = document.createElement('div');
      metaEl.className = 'note-meta';

      var tagsEl = document.createElement('div');
      tagsEl.className = 'note-tags';
      note.tags.forEach(function (t) {
        var span = document.createElement('span');
        span.className = 'tag' + (t === activeTag ? ' active' : '');
        span.textContent = t;
        span.addEventListener('click', function () {
          setTagFilter(t);
        });
        tagsEl.appendChild(span);
      });

      var actionsEl = document.createElement('div');
      actionsEl.className = 'note-actions';

      var btnEdit = document.createElement('button');
      btnEdit.className = 'btn-edit';
      btnEdit.textContent = '编辑';
      btnEdit.addEventListener('click', function () {
        startEdit(note.id);
      });

      var btnDel = document.createElement('button');
      btnDel.className = 'btn-delete';
      btnDel.textContent = '删除';
      btnDel.addEventListener('click', function () {
        if (confirm('确定删除这条笔记吗？')) {
          deleteNote(note.id);
        }
      });

      actionsEl.appendChild(btnEdit);
      actionsEl.appendChild(btnDel);

      var timeEl = document.createElement('span');
      timeEl.textContent = formatTime(note.createdAt);

      metaEl.appendChild(tagsEl);
      metaEl.appendChild(actionsEl);

      card.appendChild(titleEl);
      card.appendChild(contentEl);

      var metaRow = document.createElement('div');
      metaRow.className = 'note-meta';
      metaRow.style.marginTop = '8px';
      metaRow.style.justifyContent = 'space-between';
      metaRow.appendChild(timeEl);
      metaRow.appendChild(actionsEl);
      card.appendChild(metaRow);

      noteList.appendChild(card);
    });
  }

  function getTagFreq() {
    var freq = {};
    notes.forEach(function (n) {
      n.tags.forEach(function (t) {
        freq[t] = (freq[t] || 0) + 1;
      });
    });
    return freq;
  }

  function renderWordCloud() {
    var dpr = window.devicePixelRatio || 1;
    var rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    var W = rect.width;
    var H = rect.height;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fafafa';
    ctx.fillRect(0, 0, W, H);

    var freq = getTagFreq();
    var entries = Object.keys(freq).map(function (tag) {
      return { tag: tag, count: freq[tag] };
    });
    if (entries.length === 0) {
      ctx.fillStyle = '#ccc';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('暂无标签', W / 2, H / 2);
      return;
    }

    entries.sort(function (a, b) { return b.count - a.count; });
    var maxCount = entries[0].count;
    var minCount = entries[entries.length - 1].count;

    var minFontSize = 12;
    var maxFontSize = 40;
    var cx = W / 2;
    var cy = H / 2;

    var placed = [];

    entries.forEach(function (entry) {
      var fontSize;
      if (maxCount === minCount) {
        fontSize = Math.round((minFontSize + maxFontSize) / 2);
      } else {
        var ratio = (entry.count - minCount) / (maxCount - minCount);
        fontSize = Math.round(minFontSize + ratio * (maxFontSize - minFontSize));
      }
      ctx.font = fontSize + 'px sans-serif';
      var tw = ctx.measureText(entry.tag).width;
      var th = fontSize;

      var placedOk = false;
      var step = 0;
      var angleStep = 0.3;

      while (!placedOk && step < 2000) {
        var angle = step * angleStep;
        var radius = 3 * step * 0.15;
        var x = cx + radius * Math.cos(angle) - tw / 2;
        var y = cy + radius * Math.sin(angle) + th / 4;

        var rect2 = { x: x - 4, y: y - th - 2, w: tw + 8, h: th + 8 };

        var collision = false;
        for (var i = 0; i < placed.length; i++) {
          var p = placed[i];
          if (!(rect2.x + rect2.w < p.x || p.x + p.w < rect2.x ||
            rect2.y + rect2.h < p.y || p.y + p.h < rect2.y)) {
            collision = true;
            break;
          }
        }

        if (!collision && x >= 0 && x + tw <= W && y - th >= 0 && y <= H) {
          var hue = (entry.tag.charCodeAt(0) * 47) % 360;
          ctx.fillStyle = 'hsl(' + hue + ', 55%, 45%)';
          ctx.font = fontSize + 'px sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(entry.tag, x, y);
          placed.push(rect2);
          placedOk = true;
        }

        step++;
      }
    });
  }

  function setTagFilter(tag) {
    if (activeTag === tag) {
      activeTag = null;
    } else {
      activeTag = tag;
    }
    updateTagUI();
    renderList();
  }

  function updateTagUI() {
    if (activeTag) {
      activeTagBar.style.display = 'flex';
      activeTagName.textContent = activeTag;
    } else {
      activeTagBar.style.display = 'none';
    }
  }

  function addNote(title, content, tags) {
    var note = {
      id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
      title: title,
      content: content,
      tags: tags,
      createdAt: Date.now()
    };
    notes.push(note);
    saveNotes();
    refresh();
  }

  function updateNote(id, title, content, tags) {
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].id === id) {
        notes[i].title = title;
        notes[i].content = content;
        notes[i].tags = tags;
        break;
      }
    }
    saveNotes();
    refresh();
  }

  function deleteNote(id) {
    notes = notes.filter(function (n) { return n.id !== id; });
    saveNotes();
    refresh();
  }

  function startEdit(id) {
    var note = notes.filter(function (n) { return n.id === id; })[0];
    if (!note) return;
    editingId = id;
    inputTitle.value = note.title;
    inputContent.value = note.content;
    inputTags.value = note.tags.join(', ');
    form.querySelector('button[type="submit"]').textContent = '更新笔记';
    inputTitle.focus();
  }

  function resetForm() {
    editingId = null;
    form.reset();
    form.querySelector('button[type="submit"]').textContent = '保存笔记';
  }

  function refresh() {
    renderList();
    renderWordCloud();
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var title = inputTitle.value.trim();
    var content = inputContent.value.trim();
    var tags = parseTags(inputTags.value);
    if (!title || !content) return;

    if (editingId) {
      updateNote(editingId, title, content, tags);
    } else {
      addNote(title, content, tags);
    }
    resetForm();
  });

  inputSearch.addEventListener('input', function () {
    searchKeyword = inputSearch.value.trim();
    renderList();
  });

  btnClearFilter.addEventListener('click', function () {
    activeTag = null;
    updateTagUI();
    renderList();
  });

  btnExport.addEventListener('click', function () {
    var json = JSON.stringify(notes, null, 2);
    var blob = new Blob([json], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'notes_' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  canvas.addEventListener('click', function (e) {
    var rect = canvas.getBoundingClientRect();
    var x = e.clientX - rect.left;
    var y = e.clientY - rect.top;

    var freq = getTagFreq();
    var dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var entries = Object.keys(freq).map(function (tag) {
      return { tag: tag, count: freq[tag] };
    });
    entries.sort(function (a, b) { return b.count - a.count; });
    var maxCount = entries[0].count;
    var minCount = entries[entries.length - 1].count;
    var minFontSize = 12;
    var maxFontSize = 40;

    var W = rect.width;
    var H = rect.height;
    var cx = W / 2;
    var cy = H / 2;
    var placed = [];

    for (var ei = 0; ei < entries.length; ei++) {
      var entry = entries[ei];
      var fontSize;
      if (maxCount === minCount) {
        fontSize = Math.round((minFontSize + maxFontSize) / 2);
      } else {
        var ratio = (entry.count - minCount) / (maxCount - minCount);
        fontSize = Math.round(minFontSize + ratio * (maxFontSize - minFontSize));
      }
      ctx.font = fontSize + 'px sans-serif';
      var tw = ctx.measureText(entry.tag).width;
      var th = fontSize;

      var step = 0;
      var angleStep = 0.3;
      while (step < 2000) {
        var angle = step * angleStep;
        var radius = 3 * step * 0.15;
        var tx = cx + radius * Math.cos(angle) - tw / 2;
        var ty = cy + radius * Math.sin(angle) + th / 4;

        var rect2 = { x: tx - 4, y: ty - th - 2, w: tw + 8, h: th + 8 };

        var collision = false;
        for (var i = 0; i < placed.length; i++) {
          var p = placed[i];
          if (!(rect2.x + rect2.w < p.x || p.x + p.w < rect2.x ||
            rect2.y + rect2.h < p.y || p.y + p.h < rect2.y)) {
            collision = true;
            break;
          }
        }

        if (!collision && tx >= 0 && tx + tw <= W && ty - th >= 0 && ty <= H) {
          if (x >= rect2.x && x <= rect2.x + rect2.w && y >= rect2.y && y <= rect2.y + rect2.h) {
            setTagFilter(entry.tag);
            return;
          }
          placed.push(rect2);
          break;
        }
        step++;
      }
    }
  });

  window.addEventListener('resize', function () {
    renderWordCloud();
  });

  loadNotes();
  refresh();
})();
