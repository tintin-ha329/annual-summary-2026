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
        <p className="privacy-lead">无需账号。草稿、AI 写作和创建公开链接分别处理，你可以单独决定是否使用。</p>

        <h3>本机草稿与兴趣统计</h3>
        <p>文字和年报草稿存放在浏览器的 localStorage，照片在 IndexedDB。关闭自动保存后，只有手动保存才会更新草稿。兴趣文件仅在本机统计，本站不会自动读取第三方账号或浏览历史。只有确认加入的摘要才会成为自由记录的一部分。</p>

        <h3>生成整篇时</h3>
        <p>生成或重新生成整篇时，本站会把自由记录、引导问答、年度事件、写作设置和每张照片的编号、说明、时间、地点与关联信息转交 DeepSeek。当前成稿不会一起发送。<strong>照片文件不会发给 AI。</strong></p>

        <h3>单段重写时</h3>
        <p>点击「换一版」后会先展示待发送的文字。确认后只向本站和 DeepSeek 发送该段小标题、正文（含手动修改）与写作设置。不会附加原始素材、总标题、开篇、相邻段、结语、寄语或照片信息。</p>

        <h3>创建分享链接时</h3>
        <p>只有确认创建时，本站才会保存访客预览中的成稿快照，默认仅含标题、关键词、开篇、正文与结语。勾选后还会公开给 2027 的寄语或上传压缩配图。正文可能提到来自原始记录的个人信息，请逐项核对。</p>
        <p><strong>持有链接的任何人都可阅读和转发。</strong>链接最长有效 7 天，服务休眠、重启或更新时可能提前失效。过期快照在服务运行时每小时及启动时清理。删除凭证单独保存在创建链接的浏览器内。请在结果页「分享链接」中撤销，再清除本地数据。撤销无法收回他人已保存的副本。</p>

        <h3>服务器与第三方 AI</h3>
        <p>本站不建立公开作品列表，不在应用日志记录输入或成稿。生成请求仅用于处理和转发。服务器使用 IP 地址的加盐哈希做短期限流，计数保存在进程内存中。请勿提交不想交给第三方的敏感信息。</p>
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

        <h3>本地导出</h3>
        <p>长图、年度封面、分享卡片、故事卡片和照片墙都由本机合成，不经过服务器。</p>
        <p className="privacy-note">
          长图会包含当前纪念册中所有已填写的可见模块；照片墙只包含你上传的照片。所有导出的文件都不包含网站导航、操作按钮或其他界面元素。页面中的照片素材仅用于展示氛围；本站不使用第三方统计或广告脚本。
        </p>
      </div>
    </Modal>
  );
}
