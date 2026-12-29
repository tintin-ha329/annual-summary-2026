import { Modal } from './Modal';

export function PrivacyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="隐私与数据说明"
      size="md"
      footer={
        <button type="button" className="btn btn-primary" onClick={onClose}>
          我知道了
        </button>
      }
    >
      <div className="privacy-body">
        <p className="privacy-lead">
          这个网站想让你安心地整理自己的 2026。下面说明数据如何被处理，以及你可以控制什么。
        </p>

        <h3>不需要账号，也不建作品库</h3>
        <p>
          本站不需要注册或登录，不收集姓名、邮箱、手机号，也不会建立公开的用户作品库。你的年度总结只保存在当前浏览器里，是否复制或分享由你决定。
        </p>

        <h3>照片只在本机处理</h3>
        <p>
          选择、压缩、排序、预览、排版和导出都在你的浏览器中完成。照片文件不会上传到本站服务器，也不会发送给 AI。
          照片草稿存放在当前浏览器的 IndexedDB 中，文字草稿存放在 localStorage 中。你可以在「草稿」里关闭自动保存，或清空全部本地数据。
        </p>

        <h3>调用 AI 时发送什么</h3>
        <p>
          只有在你点击「生成」或「重新生成」时，以下内容才会发送到本站服务器并转发给 DeepSeek 用于撰写：
          你填写的自由记录、引导问答、年度事件，以及每张照片的说明、时间、地点和关联信息。<strong>照片文件本身不会发送。</strong>
          请不要填写身份证号、住址、联系方式等你不希望交给第三方处理的信息。
        </p>

        <h3>服务器与第三方 AI</h3>
        <p>
          本站服务器不建立内容数据库，不保存你的输入或生成结果，也不在应用日志中记录这些内容。服务器会处理你的 IP
          地址和请求元数据，用于限流与安全；频率计数以不可逆哈希形式只保存在内存中，重启即清空，不写入日志。
        </p>
        <p>
          DeepSeek 可能按照其隐私政策处理、保留输入与输出数据。本站无法替代或控制 DeepSeek
          的处理行为，请以它的官方政策为准。
        </p>
        <p>
          <a
            className="text-link"
            href="https://cdn.deepseek.com/policies/zh-CN/deepseek-privacy-policy.html"
            target="_blank"
            rel="noopener noreferrer"
          >
            阅读 DeepSeek 隐私政策（2026-02-10 更新）
          </a>
        </p>

        <h3>你可以控制什么</h3>
        <ul>
          <li>关闭自动保存：停止把新的草稿写入本机；</li>
          <li>一键清空：删除本机的草稿文字、照片、生成结果和自动保存设置；</li>
          <li>不输入敏感信息；生成后自行决定是否复制或导出；</li>
          <li>导出：长图和分享卡片都在本地浏览器合成并下载，不经过本站服务器。</li>
        </ul>

        <p className="privacy-note">
          导出的文件只包含年度总结本身，不包含网站导航、操作按钮或其他界面元素。页面中的照片素材仅用于展示氛围；本站不使用第三方统计或广告脚本。
        </p>
      </div>
    </Modal>
  );
}
