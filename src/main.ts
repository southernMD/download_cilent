import './style.css'

// API服务器地址
// const API_BASE_URL = 'http://localhost:3000';
const API_BASE_URL = 'https://download-searve.onrender.com';

// 文件信息接口
interface FileInfo {
  name: string;
  size: number;
  downloadUrl: string;
}

// 格式化文件大小
function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

// 获取文件列表
async function fetchFileList(): Promise<FileInfo[]> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/files`);
    if (!response.ok) {
      throw new Error('获取文件列表失败');
    }
    return await response.json();
  } catch (error) {
    console.error('获取文件列表错误:', error);
    return [];
  }
}

// 检查浏览器是否支持 File System Access API
function supportsFileSystemAccess(): boolean {
  return 'showSaveFilePicker' in window;
}

// 使用 File System Access API 进行分块下载（实时写入文件）
async function downloadWithFetch(file: FileInfo, buttonElement: HTMLButtonElement) {
  try {
    // 检查浏览器支持
    if (!supportsFileSystemAccess()) {
      alert('您的浏览器不支持 File System Access API，请使用 Chrome/Edge 90+ 或其他现代浏览器');
      return;
    }

    // 禁用按钮
    buttonElement.disabled = true;
    buttonElement.textContent = '选择保存位置...';

    // 让用户选择保存位置
    const fileHandle = await (window as any).showSaveFilePicker({
      suggestedName: file.name,
      types: [{
        description: '所有文件',
        accept: { '*/*': [] }
      }]
    });

    buttonElement.textContent = '正在连接...';

    // 开始下载
    const response = await fetch(`${API_BASE_URL}${file.downloadUrl}`);

    if (!response.ok) {
      throw new Error('下载失败');
    }

    // 获取响应体的 ReadableStream
    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('无法读取响应流');
    }

    // 获取文件总大小
    const contentLength = response.headers.get('Content-Length');
    const total = contentLength ? parseInt(contentLength, 10) : 0;

    // 创建可写流
    const writable = await fileHandle.createWritable();

    let receivedLength = 0;
    let chunkCount = 0;

    buttonElement.textContent = '下载中 0%';

    // 读取流数据并实时写入文件
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      // 直接写入每个接收到的数据块，不进行合并
      await writable.write(value);

      receivedLength += value.length;
      chunkCount++;

      // 每写入一定数量的块后输出日志
      if (chunkCount % 10 === 0) {
        console.log(`已写入 ${chunkCount} 个数据块, 总进度: ${formatFileSize(receivedLength)}/${formatFileSize(total)}`);
      }

      // 更新进度
      if (total > 0) {
        const progress = Math.round((receivedLength / total) * 100);
        buttonElement.textContent = `下载中 ${progress}%`;
      } else {
        buttonElement.textContent = `下载中 ${formatFileSize(receivedLength)}`;
      }
    }

    // 显示整合提示
    buttonElement.textContent = '⏳ 正在整合文件...';
    console.log(`下载完成，正在关闭文件流并整合数据...`);

    // 关闭可写流（这个操作会确保所有数据都写入磁盘）
    await writable.close();

    console.log(`下载完成: ${file.name}, 总大小: ${formatFileSize(receivedLength)}`);

    // 恢复按钮状态
    buttonElement.disabled = false;
    buttonElement.textContent = '✓ 下载完成';
    buttonElement.classList.add('success');
    setTimeout(() => {
      buttonElement.classList.remove('success');
      buttonElement.textContent = 'Fetch下载';
    }, 3000);

  } catch (error: any) {
    console.error('下载错误:', error);

    // 处理用户取消选择文件的情况
    if (error.name === 'AbortError') {
      buttonElement.disabled = false;
      buttonElement.textContent = 'Fetch下载';
      return;
    }

    buttonElement.disabled = false;
    buttonElement.textContent = '下载失败';
    buttonElement.classList.add('error');
    setTimeout(() => {
      buttonElement.classList.remove('error');
      buttonElement.textContent = 'Fetch下载';
    }, 2000);
  }
}

// 渲染文件列表
async function renderFileList() {
  const fileListContainer = document.querySelector<HTMLDivElement>('#file-list')!;
  fileListContainer.innerHTML = '<p class="loading">正在加载文件列表...</p>';

  const files = await fetchFileList();

  if (files.length === 0) {
    fileListContainer.innerHTML = '<p class="no-files">暂无可下载文件</p>';
    return;
  }

  const fileItems = files.map((file, index) => `
    <div class="file-item">
      <div class="file-info">
        <span class="file-name">${file.name}</span>
        <span class="file-size">${formatFileSize(file.size)}</span>
      </div>
      <div class="download-buttons">
        <a 
          href="${API_BASE_URL}${file.downloadUrl}" 
          class="download-btn a-download"
          download="${file.name}"
        >
          📎 A标签下载
        </a>
        <button 
          class="download-btn fetch-download"
          data-file-index="${index}"
        >
          🚀 Fetch下载
        </button>
      </div>
    </div>
  `).join('');

  fileListContainer.innerHTML = fileItems;

  // 为所有 fetch 下载按钮绑定事件
  const fetchButtons = fileListContainer.querySelectorAll<HTMLButtonElement>('.fetch-download');
  fetchButtons.forEach(button => {
    button.addEventListener('click', () => {
      const fileIndex = parseInt(button.dataset.fileIndex || '0', 10);
      const file = files[fileIndex];
      downloadWithFetch(file, button);
    });
  });
}

// 初始化应用
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <div class="container">
    <h1>📥 文件下载中心</h1>
    <p class="subtitle">使用流式传输技术，快速下载文件</p>
    
    <div class="controls">
      <button id="refresh-btn" class="refresh-btn">🔄 刷新列表</button>
    </div>
    
    <div id="file-list" class="file-list">
      <p class="loading">正在加载文件列表...</p>
    </div>
  </div>
`;

// 绑定刷新按钮事件
document.querySelector<HTMLButtonElement>('#refresh-btn')!.addEventListener('click', renderFileList);

// 初始加载文件列表
renderFileList();
