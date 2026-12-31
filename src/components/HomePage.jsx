import React from 'react';
import { Layout } from './Layout.jsx';
import { allProjects, workGroups } from '../data/projects.js';
import { friendLinks } from '../data/friends.js';

export function HomePage({ posts, modChart }) {
  // 专题页面 = 自定义 HTML 页面，去掉已在作品 / 车库杂物里出现的；文章 = markdown
  const projectUrls = new Set(allProjects.map((p) => p.url));
  const pages = posts.filter((p) => p.type === 'custom' && !projectUrls.has(`https://wangyufeng.org${p.url}`));
  const articles = posts.filter((p) => p.type !== 'custom');
  const films = allProjects.filter((p) => p.featured && p.group === '影像作品');
  const works = allProjects.filter((p) => p.featured && p.group !== '影像作品');
  const groupedWorks = [
    ...workGroups.map((name) => ({ name, items: works.filter((p) => p.group === name) })),
    { name: '其他', items: works.filter((p) => !workGroups.includes(p.group)) },
  ].filter((g) => g.items.length > 0);
  const garage = allProjects.filter((p) => !p.featured);

  const entry = (post) => (
    <li key={post.slug} className="entry-item">
      <a className="entry" href={post.url}>
        <time dateTime={post.date}>{post.date.replace(/-/g, '.')}</time>
        <span className="entry-title">{post.title}</span>
      </a>
    </li>
  );

  return (
    <Layout className="layout-home">
      <div className="home-grid">
        {/* 第一列：身份 + 作品 + 车库杂物 */}
        <aside className="home-side">
          <header className="home-header">
            <div className="campfire" aria-hidden="true"></div>
            <h1 className="home-name">王雨峰的博客</h1>
            <nav className="hero-links">
              <a href="https://github.com/wangyufeng0615" target="_blank" rel="noopener noreferrer">GitHub</a>
              <a href="mailto:alanwang424@gmail.com">Email</a>
            </nav>
          </header>

          <section className="home-works">
            <h2 className="home-h2">作品</h2>
            {groupedWorks.map((group) => (
              <div key={group.name} className="work-group">
                <h3 className="work-group-title">{group.name}</h3>
                <ul className="works-list">
                  {group.items.map((p) => (
                    <li key={p.name} className="work">
                      <span className={`work-sticker work-sticker-${p.sticker}`} aria-hidden="true"></span>
                      <span className="work-text">
                        <a className="work-name" href={p.url} target="_blank" rel="noopener noreferrer">{p.name}</a>
                        <span className="work-desc">{p.description}</span>
                        {p.stats && <span className="work-stats">{p.stats}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>

          <section className="home-garage">
            <h2 className="home-h2">车库杂物<span className="home-count">{garage.length}</span></h2>
            <ul className="garage-list">
              {garage.map((p) => (
                <li key={p.name} className="garage-item">
                  <span className={`work-sticker garage-sticker work-sticker-${p.sticker}`} aria-hidden="true"></span>
                  <span className="work-text">
                    <a className="garage-name" href={p.url} target="_blank" rel="noopener noreferrer">{p.name}</a>
                    <span className="garage-desc">{p.description}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="home-friends">
            <h2 className="home-h2">友链</h2>
            <ul className="friends-list">
              {friendLinks.map((friend) => (
                <li key={friend.url} className="friend-item">
                  <a className="friend-link" href={friend.url} target="_blank" rel="noopener noreferrer">
                    <span className="friend-mark" aria-hidden="true"></span>
                    <span className="friend-name">{friend.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </aside>

        {/* 顶部主展示：P 社系列 Mod 订阅量趋势图（跨中右两列，移动端紧跟站点标题） */}
        {modChart && (
          <section className="home-mod-chart" aria-label="P 社系列 Mod 订阅量趋势">
            <figure className="mod-chart-card">
              <div
                className="mod-chart-canvas"
                dangerouslySetInnerHTML={{ __html: modChart.svg }}
              />
              <figcaption className="mod-chart-foot">
                <span className="mod-chart-meta">
                  每周自动同步 Steam 创意工坊 · <time dateTime={modChart.latestDate}>{modChart.latestDate.replace(/-/g, '.')}</time>
                </span>
                <span className="mod-chart-links">
                  <a href="https://lore.wangyufeng.org/" target="_blank" rel="noopener noreferrer">模组百科 ↗</a>
                  <a href="/posts/20261202.html">复盘</a>
                  <a href="/paradox-mod-subs.svg" target="_blank" rel="noopener noreferrer">原图</a>
                </span>
              </figcaption>
            </figure>
          </section>
        )}

        {/* 第二列：文章 */}
        <main className="home-feed">
          <section className="home-writing">
            <h2 className="home-h2">文章<span className="home-count">{articles.length}</span></h2>
            <ul className="entry-list">
              {articles.map(entry)}
            </ul>
          </section>
        </main>

        {/* 第三列：专题页面 */}
        <aside className="home-notes-col">
          {films.length > 0 && (
            <section>
              <h2 className="home-h2">影像作品</h2>
              {films.map((film) => (
                <a key={film.url} className="film-link" href={film.url} target="_blank" rel="noopener noreferrer">
                  <img src={film.cover} alt="" width="1600" height="900" />
                  <span className="work-name">{film.name}</span>
                  <span className="film-meta">B 站 · {film.duration}</span>
                  <p className="work-desc">{film.description}</p>
                </a>
              ))}
            </section>
          )}
          <section className="home-notes">
            <h2 className="home-h2">专题页面<span className="home-count">{pages.length}</span></h2>
            <ul className="entry-list note-list">
              {pages.map(entry)}
            </ul>
          </section>
        </aside>
      </div>

      <footer className="home-end">
        <p className="home-machine">
          <a href="/llms.txt">llms.txt</a>
          <a href="/posts.json">posts.json</a>
          <a href="/projects.json">projects.json</a>
          <a href="/sitemap.xml">sitemap.xml</a>
        </p>
      </footer>
    </Layout>
  );
}
