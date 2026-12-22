/** 服务端数据缓存使用的 tag，写操作后统一按 tag 失效。 */
export const CACHE_TAGS = {
  /** 首页项目列表、项目详情、固件详情都挂这个 tag，任何内容写操作都会失效 */
  projects: "projects",
  /** 单个项目的详情缓存 */
  project: (id: string) => `project:${id}`,
  /** 单个项目的评论区首屏缓存 */
  projectComments: (id: string) => `project-comments:${id}`,
} as const;
