document.addEventListener('DOMContentLoaded', async () => {
  const domainDisplay = document.getElementById('domainDisplay');
  const notice = document.getElementById('notice');
  const btnAddAccount = document.getElementById('btnAddAccount');
  const mainContent = document.getElementById('mainContent');

  const MAX_SLOTS = 10; // 账号数量上限（硬编码 10 个）

  function showNotice(msg, type = 'success') {
    notice.textContent = msg;
    notice.className = `notice ${type}`;
    setTimeout(() => {
      notice.className = 'notice';
    }, 3000);
  }

  // 通用的默认名称兜底：账号 <序号>
  function defaultName(slot) {
    const idx = parseInt(slot.slice('account'.length), 10);
    return `账号 ${idx}`;
  }

  // 从存储对象里动态派生有效槽位（account1 ~ account10，按序号升序，连续无空位）
  function getSlots(data) {
    return Object.keys(data)
      .filter(k => /^account\d+$/.test(k) && data[k])
      .sort((a, b) => parseInt(a.slice('account'.length), 10) - parseInt(b.slice('account'.length), 10));
  }

  // HTML 转义，避免自定义名称破坏卡片结构
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  // 获取当前活动标签页
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('edge://') || tab.url.startsWith('about:')) {
    domainDisplay.textContent = '当前页面不支持多账号切换';
    mainContent.style.opacity = '0.5';
    document.querySelectorAll('button, input').forEach(el => el.disabled = true);
    if (btnAddAccount) btnAddAccount.disabled = true;
    return;
  }

  const currentUrl = new URL(tab.url);
  const hostname = currentUrl.hostname;
  domainDisplay.textContent = `当前站点: ${hostname}`;

  const storageKey = `switcher_store_${hostname}`;

  // 读取已保存的数据
  async function loadData() {
    const res = await chrome.storage.local.get([storageKey]);
    return res[storageKey] || {};
  }

  // 渲染单张账号卡片（沿用原有 .slot-card 结构与全部 class/id/data-slot 命名）
  function renderSlotCard(slot, data) {
    const slotData = data[slot];
    const saved = !!(slotData && Array.isArray(slotData.cookies) && slotData.cookies.length > 0);
    const customName = data[`${slot}_name`] || (slotData && slotData.name) || defaultName(slot);
    const isLocked = data[`${slot}_locked`] !== false;

    let statusText = '未保存';
    let statusClass = 'status-badge empty';
    let metaHtml = '暂无登录态数据';
    let switchDisabled = true;
    let saveDisabled = false;
    let saveTitle = '保存当前登录凭据到此槽位';
    let clearDisabled = true;
    let clearTitle = '清除登录凭证';
    let deleteDisabled = false;
    let deleteTitle = '删除此账号';
    let lockDisplay = 'none';
    let lockText = '🔒';
    let lockClass = 'btn-lock locked';
    let lockTitle = '锁定保护';

    if (saved) {
      // 已有数据
      statusText = '已保存';
      statusClass = 'status-badge saved';

      metaHtml = `保存: ${slotData.savedAt} (${slotData.cookieCount} Cookies)`;
      switchDisabled = false;

      // 锁定逻辑：已有数据时，默认处于锁定状态（除非显式设为 false）
      lockDisplay = 'inline-block';
      if (isLocked) {
        lockText = '🔒';
        lockClass = 'btn-lock locked';
        lockTitle = '当前已锁定保护。点击解锁后方可覆盖或清除';
        saveDisabled = true;
        saveTitle = '🔒 已锁定保护，点击右上角 🔒 解锁后方可覆盖保存';
        clearDisabled = true;
        clearTitle = '🔒 已锁定保护，点击右上角 🔒 解锁后方可清除';
        deleteDisabled = true;
        deleteTitle = '🔒 已锁定保护，点击右上角 🔒 解锁后方可删除';
      } else {
        lockText = '🔓';
        lockClass = 'btn-lock unlocked';
        lockTitle = '已解锁，点击可重新锁定';
        saveDisabled = false;
        saveTitle = '⚠️ 处于解锁状态，点击将覆盖当前凭据';
        clearDisabled = false;
        clearTitle = '清除当前登录凭证';
        deleteDisabled = false;
        deleteTitle = '删除此账号';
      }
    }

    return `
      <div class="slot-card" id="card-${slot}">
        <div class="slot-header">
          <div class="slot-title-wrap" title="点击可直接修改预设名称">
            <span class="slot-icon">👤</span>
            <input type="text" class="slot-title-input" id="title-${slot}" data-slot="${slot}" value="${esc(customName)}" maxlength="20" placeholder="输入名称...">
            <span class="edit-icon" title="点击编辑名称">✏️</span>
          </div>
          <div class="slot-status-wrap">
            <button class="${lockClass}" id="btn-lock-${slot}" data-slot="${slot}" title="${lockTitle}" style="display:${lockDisplay};">${lockText}</button>
            <span class="${statusClass}" id="status-${slot}">${statusText}</span>
          </div>
        </div>
        <div class="slot-meta" id="meta-${slot}">${metaHtml}</div>
        <div class="btn-group">
          <button class="btn btn-switch" data-slot="${slot}" id="btn-switch-${slot}" ${switchDisabled ? 'disabled' : ''}>⚡ 切换并刷新</button>
          <button class="btn btn-save btn-sm" data-slot="${slot}" id="btn-save-${slot}" title="${saveTitle}" ${saveDisabled ? 'disabled' : ''}>💾 保存</button>
          <button class="btn btn-clear btn-sm" data-slot="${slot}" id="btn-clear-${slot}" ${clearDisabled ? 'disabled' : ''} title="${clearTitle}">🗑️</button>
        </div>
        <div class="slot-footer" style="margin-top:8px; text-align:right;">
          <button class="btn btn-delete" data-slot="${slot}" id="btn-delete-${slot}" title="${deleteTitle}" ${deleteDisabled ? 'disabled' : ''}>❌ 删除此账号</button>
        </div>
      </div>`;
  }

  // 更新「添加账号」按钮状态（达到上限 10 个时禁用并给出明确提示）
  function updateAddButton(count) {
    if (!btnAddAccount) return;
    if (count >= MAX_SLOTS) {
      btnAddAccount.disabled = true;
      btnAddAccount.textContent = '➕ 添加账号（已达上限 10 个）';
      btnAddAccount.title = '账号数量已达上限 10 个，请先删除部分账号再添加';
    } else {
      btnAddAccount.disabled = false;
      btnAddAccount.textContent = '➕ 添加账号';
      btnAddAccount.title = '添加一个新账号槽位';
    }
  }

  // 绑定 5 类事件 + 删除事件（每次动态渲染后重新绑定）
  function bindEvents() {
    // 1. 监听名称修改（blur + Enter）
    document.querySelectorAll('.slot-title-input').forEach(titleInput => {
      const slot = titleInput.getAttribute('data-slot');

      async function saveName() {
        let val = titleInput.value.trim();
        if (!val) {
          val = defaultName(slot);
          titleInput.value = val;
        }
        const data = await loadData();
        data[`${slot}_name`] = val;
        if (data[slot]) {
          data[slot].name = val;
        }
        await chrome.storage.local.set({ [storageKey]: data });
        showNotice(`已重命名为「${val}」`, 'success');
      }

      titleInput.addEventListener('blur', saveName);
      titleInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          titleInput.blur();
        }
      });
    });

    // 2. 监听锁定/解锁按钮点击
    document.querySelectorAll('.btn-lock').forEach(btn => {
      btn.addEventListener('click', async () => {
        const slot = btn.getAttribute('data-slot');
        const data = await loadData();
        const currentLocked = data[`${slot}_locked`] !== false;
        const newLocked = !currentLocked;
        data[`${slot}_locked`] = newLocked;
        await chrome.storage.local.set({ [storageKey]: data });
        await refreshUI();

        const slotName = data[`${slot}_name`] || defaultName(slot);
        if (newLocked) {
          showNotice(`已锁定「${slotName}」，防误触保护已开启 🔒`, 'info');
        } else {
          showNotice(`已解锁「${slotName}」，现在允许保存覆盖 🔓`, 'info');
        }
      });
    });

    // 3. 监听保存按钮点击
    document.querySelectorAll('.btn-save').forEach(btn => {
      btn.addEventListener('click', async () => {
        const slot = btn.getAttribute('data-slot');
        btn.disabled = true;
        btn.textContent = '保存中...';

        try {
          const state = await captureState(slot);
          const data = await loadData();
          data[slot] = state;
          data[`${slot}_name`] = state.name;
          // 保存后默认自动锁定，防止意外覆盖
          data[`${slot}_locked`] = true;
          await chrome.storage.local.set({ [storageKey]: data });

          await refreshUI();
          showNotice(`已保存至「${state.name}」并开启锁定保护 🔒`, 'success');
        } catch (err) {
          showNotice('保存失败: ' + err.message, 'error');
        } finally {
          btn.disabled = false;
          btn.textContent = '💾 保存';
        }
      });
    });

    // 4. 监听切换并刷新按钮点击
    document.querySelectorAll('.btn-switch').forEach(btn => {
      btn.addEventListener('click', async () => {
        const slot = btn.getAttribute('data-slot');
        btn.disabled = true;
        btn.textContent = '切换中...';

        try {
          const data = await loadData();
          const targetState = data[slot];
          if (!targetState) {
            throw new Error('未找到该账号的保存数据');
          }

          const slotName = targetState.name || data[`${slot}_name`] || defaultName(slot);

          // 1. 清除当前标签页相关的旧 Cookie
          const currentCookies = await chrome.cookies.getAll({ url: tab.url });
          for (const c of currentCookies) {
            const cleanDomain = c.domain.startsWith('.') ? c.domain.slice(1) : c.domain;
            const cookieUrl = `http${c.secure ? 's' : ''}://${cleanDomain}${c.path}`;
            try {
              await chrome.cookies.remove({
                url: cookieUrl,
                name: c.name,
                storeId: c.storeId
              });
            } catch (e) {}
          }

          // 2. 注入并写入目标账号 LocalStorage & 清除 SessionStorage
          try {
            await chrome.scripting.executeScript({
              target: { tabId: tab.id },
              args: [targetState.localStorage],
              func: (storageToSet) => {
                localStorage.clear();
                sessionStorage.clear();
                if (storageToSet) {
                  for (const [k, v] of Object.entries(storageToSet)) {
                    localStorage.setItem(k, v);
                  }
                }
              }
            });
          } catch (e) {
            console.warn('注入 LocalStorage 失败:', e);
          }

          // 3. 写入保存的 Cookies
          for (const c of targetState.cookies) {
            const cleanDomain = c.domain.startsWith('.') ? c.domain.slice(1) : c.domain;
            const cookieUrl = `http${c.secure ? 's' : ''}://${cleanDomain}${c.path}`;

            const cookieDetails = {
              url: cookieUrl,
              name: c.name,
              value: c.value,
              path: c.path,
              secure: c.secure,
              httpOnly: c.httpOnly,
              storeId: c.storeId
            };

            if (!c.hostOnly) {
              cookieDetails.domain = c.domain;
            }
            if (c.sameSite && c.sameSite !== 'unspecified') {
              cookieDetails.sameSite = c.sameSite;
            }
            if (!c.session && c.expirationDate) {
              cookieDetails.expirationDate = c.expirationDate;
            }

            try {
              await chrome.cookies.set(cookieDetails);
            } catch (err) {
              console.warn('设置 Cookie 失败:', err, cookieDetails);
            }
          }

          showNotice(`已切换到「${slotName}」，刷新中...`, 'success');

          // 4. 刷新网页并关闭弹窗
          setTimeout(async () => {
            await chrome.tabs.reload(tab.id);
            window.close();
          }, 500);

        } catch (err) {
          showNotice('切换失败: ' + err.message, 'error');
          btn.disabled = false;
          btn.textContent = '⚡ 切换并刷新';
        }
      });
    });

    // 5. 监听清除按钮点击（保留自定义名称）
    document.querySelectorAll('.btn-clear').forEach(btn => {
      btn.addEventListener('click', async () => {
        const slot = btn.getAttribute('data-slot');
        const data = await loadData();
        const currentName = data[`${slot}_name`] || data[slot]?.name || defaultName(slot);
        delete data[slot];
        data[`${slot}_locked`] = false;
        await chrome.storage.local.set({ [storageKey]: data });
        await refreshUI();
        showNotice(`已清除「${currentName}」的登录数据`, 'success');
      });
    });

    // 6. 删除账号：锁定保护 + 二次确认 + 压缩编号
    document.querySelectorAll('.btn-delete').forEach(btn => {
      btn.addEventListener('click', async () => {
        const slot = btn.getAttribute('data-slot');
        const data = await loadData();

        // 锁定检查（双重防御）
        const slotData = data[slot];
        const saved = !!(slotData && Array.isArray(slotData.cookies) && slotData.cookies.length > 0);
        const isLocked = data[`${slot}_locked`] !== false;
        if (saved && isLocked) {
          showNotice('🔒 槽位处于锁定保护状态，请先解锁后再删除', 'error');
          return;
        }

        // 第一步点击：进入二次确认状态，防止误触
        if (!btn.classList.contains('confirming')) {
          // 还原其他正在确认中的删除按钮
          document.querySelectorAll('.btn-delete.confirming').forEach(otherBtn => {
            otherBtn.classList.remove('confirming');
            otherBtn.textContent = '❌ 删除此账号';
            clearTimeout(otherBtn._confirmTimer);
          });

          btn.classList.add('confirming');
          btn.textContent = '⚠️ 确定删除此账号？';

          // 3.5秒后未确认则自动恢复
          btn._confirmTimer = setTimeout(() => {
            if (btn && btn.classList.contains('confirming')) {
              btn.classList.remove('confirming');
              btn.textContent = '❌ 删除此账号';
            }
          }, 3500);
          return;
        }

        // 第二步点击：确认删除，清除倒计时
        clearTimeout(btn._confirmTimer);
        btn.disabled = true;
        btn.textContent = '删除中...';

        const currentName = data[`${slot}_name`] || data[slot]?.name || defaultName(slot);

        // 直接删除目标槽位，不移动或重命名其他槽位
        delete data[slot];
        delete data[`${slot}_name`];
        delete data[`${slot}_locked`];

        await chrome.storage.local.set({ [storageKey]: data });
        await refreshUI();
        showNotice(`已删除「${currentName}」`, 'success');
      });
    });
  }

  // 刷新 UI 状态（动态渲染卡片列表 + 绑定事件 + 更新添加按钮）
  async function refreshUI() {
    const data = await loadData();
    const slots = getSlots(data);

    // 用户正在编辑名称时不重绘，避免输入被打断
    if (document.activeElement && document.activeElement.classList.contains('slot-title-input')) {
      return;
    }

    // innerHTML 内容仅来自扩展自身存储的数据，自定义名称已经过 esc() 转义，无外部注入风险
    if (slots.length === 0) {
      // 空态：没有任何账号时给出提示，保留添加按钮
      mainContent.innerHTML = `
        <div class="slot-card empty-state" id="emptyState" style="text-align:center; padding:28px 12px; color:#999;">
          <div style="font-size:32px; margin-bottom:8px;">📭</div>
          <div>暂无账号，点击下方「添加账号」开始</div>
        </div>`;
    } else {
      mainContent.innerHTML = slots.map(slot => renderSlotCard(slot, data)).join('');
    }

    updateAddButton(slots.length);
    bindEvents();
  }

  // 捕获当前页面的 Cookies 和 LocalStorage
  async function captureState(slot) {
    const titleInput = document.getElementById(`title-${slot}`);
    const name = (titleInput && titleInput.value.trim()) || defaultName(slot);

    // 1. 获取所有与当前 URL 相关的 cookies
    const cookiesByUrl = await chrome.cookies.getAll({ url: tab.url });
    // 兼容根域名 cookies
    const cookiesByDomain = await chrome.cookies.getAll({ domain: hostname });

    const cookieMap = new Map();
    [...cookiesByUrl, ...cookiesByDomain].forEach(c => {
      const id = `${c.domain}|${c.path}|${c.name}`;
      if (!cookieMap.has(id)) {
        cookieMap.set(id, c);
      }
    });
    const cookies = Array.from(cookieMap.values());

    // 2. 注入脚本抓取 LocalStorage
    let localStorageData = {};
    try {
      const [res] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const store = {};
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            store[key] = localStorage.getItem(key);
          }
          return store;
        }
      });
      if (res && res.result) {
        localStorageData = res.result;
      }
    } catch (e) {
      console.warn('获取 LocalStorage 失败:', e);
    }

    return {
      name,
      tabUrl: tab.url,
      savedAt: new Date().toLocaleTimeString(),
      cookieCount: cookies.length,
      cookies,
      localStorage: localStorageData
    };
  }

  // 添加账号：在末尾新增一个空槽位（accountN），达到上限 10 时禁止并提示
  if (btnAddAccount) {
    btnAddAccount.addEventListener('click', async () => {
      const data = await loadData();
      const slots = getSlots(data);

      if (slots.length >= MAX_SLOTS) {
        showNotice('账号数量已达上限（10 个），无法继续添加，请先删除部分账号', 'error');
        return;
      }

      // 找到第一个未被占用的编号（保持连续无空位）
      let n = 1;
      while (n <= MAX_SLOTS && data[`account${n}`]) n++;
      if (n > MAX_SLOTS) {
        showNotice('账号数量已达上限（10 个），无法继续添加', 'error');
        return;
      }

      const slot = `account${n}`;
      data[slot] = {
        name: `账号 ${n}`,
        tabUrl: tab.url,
        savedAt: '',
        cookieCount: 0,
        cookies: [],
        localStorage: {}
      };
      await chrome.storage.local.set({ [storageKey]: data });
      await refreshUI();
      showNotice(`已添加「账号 ${n}」，请登录后点击 💾 保存`, 'success');

      if (slots.length + 1 >= MAX_SLOTS) {
        showNotice('已添加第 10 个账号，账号数量已达上限 10 个', 'info');
      }
    });
  }

  await refreshUI();
});
