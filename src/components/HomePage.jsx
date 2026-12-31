import React from 'react';
import { Layout } from './Layout.jsx';
import { allProjects } from '../data/projects.js';
import { friendLinks } from '../data/friends.js';

const STEAM_WORKSHOP_URL = 'https://steamcommunity.com/profiles/76561198021158813/myworkshopfiles/';
const PARADOX_LORE_URL = 'https://lore.wangyufeng.org/';

export function HomePage({ posts, modChart }) {
  // 专题 = 自定义 HTML 页面（排除已在作品 / 车库杂物里的）；文章 = markdown
  const projectUrls = new Set(allProjects.map((p) => p.url));
  const pages = posts.filter((p) => p.type === 'custom' && !projectUrls.has(`https://wangyufeng.org${p.url}`));
  const articles = posts.filter((p) => p.type !== 'custom');

  const interactiveWorks = allProjects.filter((p) => p.featured && p.group === '互动与游戏');
  const films = allProjects.filter((p) => p.featured && p.group === '影像作品');
  const toolWorks = allProjects.filter((p) => p.featured && p.group === '工具与应用');
  const garage = allProjects.filter((p) => !p.featured);

  const renderWorkItem = (p) => (
    <li key={p.name} className="work">
      <span className={`work-sticker work-sticker-${p.sticker}`} aria-hidden="true"></span>
      <span className="work-text">
        <a className="work-name" href={p.url} target="_blank" rel="noopener noreferrer">{p.name}</a>
        <span className="work-desc">{p.description}</span>
        {p.stats && <span className="work-stats">{p.stats}</span>}
      </span>
    </li>
  );

  return (
    <Layout className="layout-home">
      {/* 顶部通栏：篝火 + 站点名 + 联系入口 */}
      <header className="home-masthead">
        <div className="home-brand">
          <div className="campfire" aria-hidden="true"></div>
          <h1 className="home-name">王雨峰的博客</h1>
        </div>
        <nav className="hero-links" aria-label="外部链接">
          <a href="https://github.com/wangyufeng0615" target="_blank" rel="noopener noreferrer">GitHub</a>
          <a href="mailto:alanwang424@gmail.com">Email</a>
        </nav>
      </header>

      {/* 主体两栏：左作品，右阅读（专题 + 文章） */}
      <div className="home-grid">
        <section className="home-col-works" aria-label="作品与项目">
          <div className="home-block">
            <h2 className="home-h2">作品</h2>

            {modChart && (
              <div className="work-group work-group-mods">
                <div className="work-group-head">
                  <h3 className="work-group-title">P 社模组</h3>
                  <div className="work-group-links">
                    <a href={STEAM_WORKSHOP_URL} target="_blank" rel="noopener noreferrer">Steam 工坊 ↗</a>
                    <a href={PARADOX_LORE_URL} target="_blank" rel="noopener noreferrer">模组百科 ↗</a>
                    <a href="/posts/20261202.html">复盘</a>
                  </div>
                </div>
                <figure className="mod-chart-card">
                  <div
                    className="mod-chart-canvas"
                    dangerouslySetInnerHTML={{ __html: modChart.svg }}
                  />
                  <figcaption className="mod-chart-foot">
                    <span>每周自动更新 · <time dateTime={modChart.latestDate}>{modChart.latestDate.replace(/-/g, '.')}</time></span>
                    <a href="/paradox-mod-subs.svg" target="_blank" rel="noopener noreferrer">原图</a>
                  </figcaption>
                </figure>
              </div>
            )}

            <div className="work-group">
              <h3 className="work-group-title">互动与影像</h3>
              <ul className="works-list">
                {interactiveWorks.map(renderWorkItem)}
                {films.map((film) => (
                  <li key={film.url} className="work work-film">
                    <a className="work-film-thumb" href={film.url} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true">
                      <img src={film.cover} alt="" width="1600" height="900" />
                    </a>
                    <span className="work-text">
                      <span className="work-title-row">
                        <a className="work-name" href={film.url} target="_blank" rel="noopener noreferrer">{film.name}</a>
                        <span className="film-meta">B 站 · {film.duration}</span>
                      </span>
                      <span className="work-desc">{film.description}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {toolWorks.length > 0 && (
              <div className="work-group">
                <h3 className="work-group-title">工具</h3>
                <ul className="works-list">
                  {toolWorks.map(renderWorkItem)}
                </ul>
              </div>
            )}
          </div>

          <div className="home-block home-garage">
            <h2 className="home-h2">车库杂物<span className="home-count">{garage.length}</span></h2>
            <ul className="garage-list">
              {garage.map((p) => (
                <li key={p.name} className="garage-item">
                  <a className="garage-name" href={p.url} target="_blank" rel="noopener noreferrer">{p.name}</a>
                  <span className="garage-desc">{p.description}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div className="home-col-reading">
          {pages.length > 0 && (
            <section className="home-block home-notes">
              <h2 className="home-h2">专题<span className="home-count">{pages.length}</span></h2>
              <ul className="topic-grid">
                {pages.map((post) => (
                  <li key={post.slug} className="topic-item">
                    <a className="topic-card" href={post.url}>
                      <span className="topic-title">{post.title}</span>
                      <time dateTime={post.date}>{post.date.replace(/-/g, '.')}</time>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="home-block home-writing">
            <h2 className="home-h2">文章<span className="home-count">{articles.length}</span></h2>
            <ul className="entry-list">
              {articles.map((post) => (
                <li key={post.slug} className="entry-item">
                  <a className="entry" href={post.url}>
                    <time dateTime={post.date}>{post.date.replace(/-/g, '.')}</time>
                    <span className="entry-title">{post.title}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <footer className="home-end">
        <div className="home-friends-inline">
          <span className="home-friends-label">友链</span>
          <ul className="friends-list">
            {friendLinks.map((friend) => (
              <li key={friend.url} className="friend-item">
                <a className="friend-link" href={friend.url} target="_blank" rel="noopener noreferrer">
                  {friend.name}
                </a>
              </li>
            ))}
          </ul>
        </div>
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
