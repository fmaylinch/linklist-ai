import { ArrowUpRight } from "lucide-react";
import { sample } from "../lib/demo";
import { Account } from "./forms";
import { Brand, Cover, Meter } from "./ui";

const art = sample().items;
export function Welcome({
  available,
  explore,
}: {
  available: boolean;
  explore: () => void;
}) {
  return (
    <main className="welcome">
      <div className="gallery" aria-hidden="true">
        <div className="stack">
          {[1, 5, 0, 2, 4, 3].map((index) => {
            const item = art[index];
            return (
              <div key={item.id}>
                <div className="face">
                  <Cover item={item} />
                  <div className="copy">
                    <h2>{item.title}</h2>
                    <p>{item.author}</p>
                  </div>
                </div>
                <Meter score={item.score} />
              </div>
            );
          })}
        </div>
      </div>
      <div className="authArea">
        <div className="authBox">
          <Brand />
          {available ? (
            <Account landing />
          ) : (
            <div className="authTitle">
              <h1>Explore Linklist</h1>
              <p>
                Sign-in is unavailable while the database is being connected.
                Try the demo to save links in this browser.
              </p>
            </div>
          )}
          <button
            className={available ? "tryDemo" : "primary"}
            onClick={explore}
          >
            Explore demo
            <ArrowUpRight size={16} />
          </button>
        </div>
      </div>
    </main>
  );
}
