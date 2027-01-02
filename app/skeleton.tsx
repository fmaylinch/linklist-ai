import { Menu, Search } from "lucide-react";
import { Brand } from "./ui";

export function LibrarySkeleton() {
  return (
    <div
      className="shell skeleton"
      role="status"
      aria-label="Loading items"
      aria-busy="true"
    >
      <aside aria-hidden="true">
        <Brand />
        <div className="navscroll">
          {Array.from({ length: 6 }, (_, index) => (
            <i key={index} />
          ))}
        </div>
      </aside>
      <main className="collection" aria-hidden="true">
        <header>
          <div className="row mobile">
            <Menu />
            <Brand />
          </div>
          <div className="heading desktop">
            <h1>&nbsp;</h1>
          </div>
          <span className="primary">&nbsp;</span>
        </header>
        <div className="mobile heading">
          <h1>&nbsp;</h1>
        </div>
        <div className="searchbar">
          <div className="field">
            <Search />
            <i />
          </div>
        </div>
        <div className="chipRows">
          <div className="tagbar">
            {[1, 2, 3, 4].map((n) => (
              <i className="tagChip" key={n}>
                &nbsp;
              </i>
            ))}
          </div>
        </div>
        <div className="toolbar">
          <i />
          <i />
        </div>
        <div className="cards">
          {Array.from({ length: 12 }, (_, index) => (
            <div key={index}>
              <div className="face">
                <span className="cover" />
                <div className="copy">
                  <i />
                  <i />
                  <i />
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
