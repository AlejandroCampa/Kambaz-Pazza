// src/pazza/PazzaApp.jsx
// React 18 + Vite. Requires: react-quill@2.0.0, quill@1.3.7
// Also import once in your app entry: import "react-quill/dist/quill.snow.css";

import React, { useEffect, useMemo, useRef, useState } from "react";
import ReactQuill from "react-quill"; // 2.0.0
import { apiGet, apiPost, apiPatch, apiDelete } from "./api";

/**

 * - courseId (string) e.g., "CS3200-SP25"
 * - userId (string)
 * - userRole ("student"|"instructor")
 * - baseUrl (optional) defaults to import.meta.env.VITE_API_BASE
 */
export default function PazzaApp({ courseId, userId, userRole, baseUrl }) {
    const API = "http://localhost:8080";  // just for local test
    console.log("Pazza API base =", API); // should be http://localhost:8080

  const headers = useMemo(
    () => ({
      "x-user-id": userId,
      "x-user-role": userRole,
      "x-course-id": courseId,
    }),
    [userId, userRole, courseId]
  );

  // UI State
  const [folders, setFolders] = useState([]);
  const [selectedFolderId, setSelectedFolderId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [view, setView] = useState("posts"); // "posts" | "new" | "manage"
  const [posts, setPosts] = useState([]);
  const [activePostId, setActivePostId] = useState(null);
  const [activePost, setActivePost] = useState(null);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  // New Post form
  const [postType, setPostType] = useState("question"); // question | note
  const [postAudience, setPostAudience] = useState({ all: true, individuals: "" });
  const [postFolderIds, setPostFolderIds] = useState([]);
  const [postSummary, setPostSummary] = useState("");
  const [postDetails, setPostDetails] = useState("");
  const [formErrors, setFormErrors] = useState({});

  // Answer/discussion ephemeral
  const [newStudentAnswer, setNewStudentAnswer] = useState("");
  const [newInstructorAnswer, setNewInstructorAnswer] = useState("");
  const [newDiscussion, setNewDiscussion] = useState("");

  // Fetch Folders & Stats
  useEffect(() => {
    (async () => {
      try {
        const [fs, st] = await Promise.all([
          apiGet(`${API}/api/courses/${courseId}/pazza/folders`, headers),
          apiGet(`${API}/api/courses/${courseId}/pazza/stats`, headers),
        ]);
        setFolders(fs || []);
        setStats(st || null);
      } catch (e) {
        console.error(e);
        setError("Failed to load folders or stats.");
      }
    })();
  }, [API, courseId, headers]);

  // Fetch Posts (optionally by folder)
  const refreshPosts = async (folderId = selectedFolderId) => {
    setLoading(true);
    setError("");
    try {
      const url = folderId
        ? `${API}/api/courses/${courseId}/pazza/posts?folder=${encodeURIComponent(
            folderId
          )}`
        : `${API}/api/courses/${courseId}/pazza/posts`;
      const data = await apiGet(url, headers);
      setPosts((data || []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
    } catch (e) {
      console.error(e);
      setError("Failed to load posts.");
    } finally {
      setLoading(false);
    }
    console.log("GET posts URL =", url, "headers =", headers);

  };

  useEffect(() => {
    refreshPosts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFolderId]);

  // Fetch active post when id changes
  useEffect(() => {
    if (!activePostId) return;
    (async () => {
      setLoading(true);
      try {
        const p = await apiGet(`${API}/api/pazza/posts/${activePostId}`, headers);
        setActivePost(p);
      } catch (e) {
        console.error(e);
        setError("Failed to load post.");
      } finally {
        setLoading(false);
      }
    })();
  }, [activePostId, API, headers]);

  const grouped = useMemo(() => bucketPosts(posts), [posts]);

  const resetNewPost = () => {
    setPostType("question");
    setPostAudience({ all: true, individuals: "" });
    setPostFolderIds([]);
    setPostSummary("");
    setPostDetails("");
    setFormErrors({});
  };

  // New Post Submit
// New Post Submit
const submitNewPost = async () => {
    const errs = validateNewPost({
      postType, postAudience, postFolderIds, postSummary, postDetails
    });
    setFormErrors(errs);
    if (Object.keys(errs).length) return;
  
    const payload = {
      type: postType,
      summary: postSummary.trim(),
      detailsHtml: postDetails,
      folders: postFolderIds,
      visibility: "class",
    };
  
    try {
      const p = await apiPost(`${API}/api/courses/${courseId}/pazza/posts`, payload, headers);
      resetNewPost();
      setView("posts");
      setSelectedFolderId(null);
      await refreshPosts();
      setActivePostId(p?._id || null);
    } catch (e) {
      console.error(e);
      setError("Failed to create post.");
    }
  };
  
  
  

  // Post actions
  const deletePost = async (postId) => {
    if (!confirm("Delete this post?")) return;
    try {
      await apiDelete(`${API}/api/pazza/posts/${postId}`, headers);
      if (activePostId === postId) setActivePostId(null);
      await refreshPosts();
    } catch (e) {
      console.error(e);
      setError("Failed to delete post.");
    }
  };

  const updatePost = async (postId, patch) => {
    try {
      const p = await apiPatch(`${API}/api/pazza/posts/${postId}`, patch, headers);
      setActivePost(p);
      await refreshPosts();
    } catch (e) {
      console.error(e);
      setError("Failed to update post.");
    }
  };

  const addAnswer = async (postId, role, html) => {
    if (!html || !html.replace(/<[^>]*>/g, "").trim()) return;
    try {
      const a = await apiPost(
        `${API}/api/pazza/posts/${postId}/answers`,
        { detailsHtml: html },           // <-- exact shape server expects
        headers
      );
      setActivePost((prev) => ({ ...prev, answers: [a, ...(prev?.answers || [])] }));
      role === "student" ? setNewStudentAnswer("") : setNewInstructorAnswer("");
      await refreshPosts();
    } catch (e) {
      console.error(e);
      setError("Failed to add answer.");
    }
  };
  
  const editAnswer = async (id, html) => {
    try {
      const a = await apiPatch(`${API}/api/pazza/answers/${id}`, { detailsHtml: html }, headers);
      setActivePost((prev) => ({
        ...prev,
        answers: (prev?.answers || []).map((x) => (x._id === id ? a : x)),
      }));
    } catch (e) {
      console.error(e);
      setError("Failed to edit answer.");
    }
  };


  const deleteAnswer = async (id) => {
    if (!confirm("Delete this answer?")) return;
    try {
      await apiDelete(`${API}/api/pazza/answers/${id}`, headers);
      setActivePost((prev) => ({
        ...prev,
        answers: (prev?.answers || []).filter((x) => x._id !== id),
      }));
      await refreshPosts();
    } catch (e) {
      console.error(e);
      setError("Failed to delete answer.");
    }
  };

  // Discussions actions (nested replies by simple parentId relation)
  const addDiscussion = async (postId, html, parentId = null) => {
    if (!html || !html.replace(/<[^>]*>/g, "").trim()) return;
    try {
      const d = await apiPost(`${API}/api/pazza/posts/${postId}/discussions`, { text: html, parentId }, headers);
      setActivePost((prev) => ({ ...prev, discussions: [d, ...(prev?.discussions || [])] }));
      setNewDiscussion("");
    } catch (e) {
      console.error(e);
      setError("Failed to add discussion.");
    }
  };
  const editDiscussion = async (id, patch) => {
    try {
      const d = await apiPatch(`${API}/api/pazza/discussions/${id}`, patch, headers);
      setActivePost((prev) => ({
        ...prev,
        discussions: (prev?.discussions || []).map((x) => (x._id === id ? d : x)),
      }));
    } catch (e) {
      console.error(e);
      setError("Failed to edit discussion.");
    }
  };
  const deleteDiscussion = async (id) => {
    if (!confirm("Delete this discussion?")) return;
    try {
      await apiDelete(`${API}/api/pazza/discussions/${id}`, headers);
      setActivePost((prev) => ({
        ...prev,
        discussions: (prev?.discussions || []).filter((x) => x._id !== id),
      }));
    } catch (e) {
      console.error(e);
      setError("Failed to delete discussion.");
    }
  };

  // Derived
  const selectedFolder = folders.find((f) => f._id === selectedFolderId) || null;
  const canManage = userRole === "instructor";

  return (
    <div style={S.appWrap}>
      {/* Fixed Top Nav */}
      <div style={S.topNav}>
        <button style={S.iconBtn} onClick={() => setSidebarOpen((v) => !v)} title="Toggle sidebar">
          ☰
        </button>
        <div style={{ fontWeight: 700 }}>Pazza · {courseId}</div>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <NavTab label="Posts" active={view === "posts"} onClick={() => setView("posts")} />
          <NavTab label="New Post" active={view === "new"} onClick={() => setView("new")} />
          {canManage && (
            <NavTab label="Manage Class" active={view === "manage"} onClick={() => setView("manage")} />
          )}
        </div>
      </div>

      {/* Layout */}
      <div style={S.bodyRow}>
        {/* Sidebar */}
        {sidebarOpen && (
          <aside style={S.sidebar}>
            <div style={S.sidebarHeader}>Folders</div>
            <button
              style={{ ...S.filterBtn, ...(selectedFolderId === null ? S.selected : {}) }}
              onClick={() => setSelectedFolderId(null)}
            >
              All
            </button>
            {folders.map((f) => (
              <button
                key={f._id}
                style={{ ...S.filterBtn, ...(selectedFolderId === f._id ? S.selected : {}) }}
                onClick={() => setSelectedFolderId(f._id)}
              >
                {f.name}
              </button>
            ))}
            <div style={S.sidebarFooter}>
              <small>Class at a Glance</small>
              <div style={S.statRow}>
                <span>Total Posts</span>
                <b>{stats?.totalPosts ?? "-"}</b>
              </div>
              <div style={S.statRow}>
                <span>Instructor Responses</span>
                <b>{stats?.instructorResponses ?? "-"}</b>
                </div>
                <div style={S.statRow}>
                <span>Student Responses</span>
                <b>{stats?.studentResponses ?? "-"}</b>
                </div>
                <div style={S.statRow}>
                <span>Unanswered</span>
                <b>{stats?.unanswered ?? "-"}</b>
                </div>
            </div>
          </aside>
        )}

        {/* Main */}
        <main style={S.main}>
          {error && <div style={S.error}>{error}</div>}
          {view === "posts" && (
            <div style={{ display: "grid", gridTemplateColumns: "340px 1fr", gap: 16, height: "calc(100vh - 64px)" }}>
              {/* Collapsible list of posts */}
              <div style={S.postListCol}>
                <div style={S.listHeader}>
                  <div>
                    <b>{selectedFolder ? selectedFolder.name : "All Posts"}</b>
                    <div style={{ fontSize: 12, opacity: 0.7 }}>
                      {loading ? "Loading…" : `${posts.length} post${posts.length !== 1 ? "s" : ""}`}
                    </div>
                  </div>
                  <button style={S.smallBtn} onClick={() => refreshPosts()}>↻ Refresh</button>
                </div>
                <GroupedAccordions grouped={grouped} activeId={activePostId} onSelect={setActivePostId} />
              </div>

              {/* Post screen */}
              <div style={S.postPane}>
                {!activePostId && <div style={S.empty}>Select a post to view</div>}
                {activePostId && !activePost && <div style={S.empty}>Loading…</div>}
                {activePost && (
                  <PostView
                    post={activePost}
                    canManage={canManage || activePost.authorId === userId}
                    onDelete={() => deletePost(activePost._id)}
                    onUpdate={(patch) => updatePost(activePost._id, patch)}
                    onAddAnswer={(role, html) => addAnswer(activePost._id, role, html)}
                    onEditAnswer={editAnswer}
                    onDeleteAnswer={deleteAnswer}
                    onAddDiscussion={(html, parentId) => addDiscussion(activePost._id, html, parentId)}
                    onEditDiscussion={editDiscussion}
                    onDeleteDiscussion={deleteDiscussion}
                  />
                )}
              </div>
            </div>
          )}

          {view === "new" && (
            <NewPostForm
              folders={folders}
              postType={postType}
              setPostType={setPostType}
              postAudience={postAudience}
              setPostAudience={setPostAudience}
              postFolderIds={postFolderIds}
              setPostFolderIds={setPostFolderIds}
              postSummary={postSummary}
              setPostSummary={setPostSummary}
              postDetails={postDetails}
              setPostDetails={setPostDetails}
              formErrors={formErrors}
              onSubmit={submitNewPost}
            />
          )}

          {view === "manage" && (
            canManage ? (
              <ManageFolders
                API={API}
                courseId={courseId}
                headers={headers}
                folders={folders}
                setFolders={setFolders}
              />
            ) : (
              <div style={S.empty}>Only instructors can access Manage Class.</div>
            )
          )}
        </main>
      </div>
    </div>
  );
}

/* ------------------------ UI Subcomponents ------------------------ */
function NavTab({ label, active, onClick }) {
  return (
    <button onClick={onClick} style={{
      padding: "8px 12px",
      borderRadius: 8,
      border: "1px solid #e5e7eb",
      background: active ? "#111827" : "#fff",
      color: active ? "#fff" : "#111827",
      fontWeight: 600,
      cursor: "pointer",
    }}>{label}</button>
  );
}

function GroupedAccordions({ grouped, activeId, onSelect }) {
  const [openKeys, setOpenKeys] = useState(() => new Set(Object.keys(grouped)));
  const toggle = (k) => {
    const s = new Set(openKeys);
    s.has(k) ? s.delete(k) : s.add(k);
    setOpenKeys(s);
  };
  return (
    <div style={{ overflow: "auto", height: "calc(100vh - 64px - 20px)" }}>
      {Object.entries(grouped).map(([label, list]) => (
        <div key={label} style={S.accordion}>
          <button style={S.accordionHdr} onClick={() => toggle(label)}>
            <b>{label}</b>
            <span style={{ opacity: 0.7 }}>{list.length}</span>
          </button>
          {openKeys.has(label) && (
            <div>
              {list.map((p) => (
                <button
                  key={p._id}
                  onClick={() => onSelect(p._id)}
                  style={{
                    ...S.postItem,
                    ...(activeId === p._id ? S.selectedItem : {}),
                  }}
                >
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <span style={S.roleTag(p.type)}>{p.type === "note" ? "Note" : "Q"}</span>
                    <b style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.summary}</b>
                  </div>
                  <div style={S.metaRow}>
                    <span title={new Date(p.createdAt).toLocaleString()}>{timeAgo(p.createdAt)}</span>
                    <span>·</span>
                    <span>{(p.folders || []).map((f) => f.name).join(", ")}</span>
                    {typeof p.views === "number" && (<><span>·</span><span>{p.views} views</span></>)}
                  </div>
                  <div style={S.preview} dangerouslySetInnerHTML={{
                        __html:
                            stripHtml(p.detailsHtml).slice(0, 120) +
                            (stripHtml(p.detailsHtml).length > 120 ? "…" : "")
                        }} />
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function PostView({ post, canManage, onDelete, onUpdate, onAddAnswer, onEditAnswer, onDeleteAnswer, onAddDiscussion, onEditDiscussion, onDeleteDiscussion }) {
  const [editingSummary, setEditingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState(post.summary);
  const [resolved, setResolved] = useState(!!post.resolved);

  useEffect(() => setSummaryDraft(post.summary), [post.summary]);
  useEffect(() => setResolved(!!post.resolved), [post.resolved]);

  const toggleResolved = async () => {
    const next = !resolved;
    setResolved(next);
    await onUpdate({ resolved: next });
  };

  const saveSummary = async () => {
    await onUpdate({ summary: summaryDraft.slice(0, 100) });
    setEditingSummary(false);
  };

  // Thread tree for discussions
  const tree = useMemo(() => buildTree(post.discussions || []), [post.discussions]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, height: "100%" }}>
      {/* Meta */}
      <div style={S.card}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={S.roleTag(post.type)}>{post.type === "note" ? "Note" : "Question"}</span>
              {!editingSummary ? (
                <h2 style={{ margin: 0 }}>{post.summary}</h2>
              ) : (
                <input value={summaryDraft} onChange={(e) => setSummaryDraft(e.target.value)} maxLength={100} style={S.input} />
              )}
            </div>
            <div style={S.metaRow}>
              <span title={new Date(post.createdAt).toLocaleString()}>{timeAgo(post.createdAt)}</span>
              <span>·</span>
              <span>by {post.authorName || post.authorId}</span>
              <span>·</span>
              <span>{(post.folders || []).map((f) => f.name).join(", ")}</span>
              {typeof post.views === "number" && (<><span>·</span><span>{post.viewsCount} views</span></>)}
            </div>
          </div>
          {canManage && (
            <div style={{ display: "flex", gap: 8 }}>
              {!editingSummary ? (
                <button style={S.smallBtn} onClick={() => setEditingSummary(true)}>Edit</button>
              ) : (
                <>
                  <button style={S.smallBtn} onClick={saveSummary}>Save</button>
                  <button style={S.smallBtn} onClick={() => setEditingSummary(false)}>Cancel</button>
                </>
              )}
              <button style={S.smallBtn} onClick={onDelete}>Delete</button>
            </div>
          )}
        </div>
        {/* Details */}
        <div style={{ marginTop: 8 }} className="ql-snow">
          <div className="ql-editor" dangerouslySetInnerHTML={{ __html: post.detailsHtml }} />
        </div>
        {/* Resolved toggle */}
        <div style={{ marginTop: 8 }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <input type="checkbox" checked={resolved} onChange={toggleResolved} />
            <span>{resolved ? "Resolved" : "Unresolved"}</span>
          </label>
        </div>
      </div>

      {/* Answers */}
      <div style={S.grid2}>
        <AnswerSection
          title="Student Answers"
          answers={(post.answers || []).filter((a) => a.role === "student")}
          canEditDelete={canManage || false}
          onEdit={onEditAnswer}
          onDelete={onDeleteAnswer}
        >
          <RTE value={newStudentAnswer} onChange={setNewStudentAnswer} placeholder="Write a student answer…" />
          <button style={S.primaryBtn} onClick={() => onAddAnswer(post._id, "student", newStudentAnswer)}>Post Student Answer</button>
        </AnswerSection>
        <AnswerSection
          title="Instructor Answers"
          answers={(post.answers || []).filter((a) => a.role === "instructor")}
          canEditDelete={canManage}
          onEdit={onEditAnswer}
          onDelete={onDeleteAnswer}
        >
          <RTE value={newInstructorAnswer} onChange={setNewInstructorAnswer} placeholder="Write an instructor answer…" />
          <button style={S.primaryBtn} onClick={() => onAddAnswer(post._id, "instructor", newInstructorAnswer)}>Post Instructor Answer</button>
        </AnswerSection>
      </div>

      {/* Discussions */}
      <div style={S.card}>
        <h3 style={{ marginTop: 0 }}>Follow-up Discussions</h3>
        <div style={{ marginBottom: 8 }}>
          <RTE value={newDiscussion} onChange={setNewDiscussion} placeholder="Start a discussion…" />
          <button style={S.primaryBtn} onClick={() => onAddDiscussion(newDiscussion, null)}>Post Discussion</button>
        </div>
        <Thread
          nodes={tree}
          onReply={(parentId, html) => onAddDiscussion(html, parentId)}
          onEdit={(id, html) => onEditDiscussion(id, { text: html })}
          onToggleResolved={(id, current) => onEditDiscussion(id, { resolved: !current })}
          onDelete={(id) => onDeleteDiscussion(id)}
        />
      </div>
    </div>
  );
}

function AnswerSection({ title, answers, canEditDelete, onEdit, onDelete, children }) {
  const [editingId, setEditingId] = useState(null);
  const [editHtml, setEditHtml] = useState("");
  return (
    <div style={S.card}>
      <h3 style={{ marginTop: 0 }}>{title}</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {children}
        <div style={{ height: 1, background: "#eee" }} />
        {(answers || []).length === 0 && <div style={S.empty}>No answers yet.</div>}
        {(answers || []).map((a) => (
          <div key={a._id} style={S.answer}>
            <div style={S.metaRow}>
              <b>{a.authorName || a.authorId}</b>
              <span>·</span>
              <span title={new Date(a.createdAt).toLocaleString()}>{timeAgo(a.createdAt)}</span>
            </div>
            {editingId === a._id ? (
              <>
                <RTE value={editHtml} onChange={setEditHtml} />
                <div style={{ display: "flex", gap: 8 }}>
                  <button style={S.smallBtn} onClick={async () => { await onEdit(a._id, editHtml); setEditingId(null); }}>Save</button>
                  <button style={S.smallBtn} onClick={() => setEditingId(null)}>Cancel</button>
                </div>
              </>
            ) : (
              <div className="ql-snow"><div className="ql-editor" dangerouslySetInnerHTML={{ __html: a.html }} /></div>
            )}
            {canEditDelete && editingId !== a._id && (
              <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                <button style={S.smallBtn} onClick={() => { setEditingId(a._id); setEditHtml(a.html); }}>Edit</button>
                <button style={S.smallBtn} onClick={() => onDelete(a._id)}>Delete</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Thread({ nodes, onReply, onEdit, onToggleResolved, onDelete }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {nodes.map((n) => (
        <ThreadNode key={n._id} node={n} level={0} onReply={onReply} onEdit={onEdit} onToggleResolved={onToggleResolved} onDelete={onDelete} />
      ))}
    </div>
  );
}

function ThreadNode({ node, level, onReply, onEdit, onToggleResolved, onDelete }) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [replyHtml, setReplyHtml] = useState("");
  const [editHtml, setEditHtml] = useState(node.html);
  return (
    <div style={{ marginLeft: level * 16, borderLeft: level ? "2px solid #eee" : "none", paddingLeft: level ? 12 : 0 }}>
      <div style={S.discussionRow}>
        <div>
          <div style={S.metaRow}>
            <b>{node.authorName || node.authorId}</b>
            <span>·</span>
            <span title={new Date(node.createdAt).toLocaleString()}>{timeAgo(node.createdAt)}</span>
            {typeof node.resolved === "boolean" && (
              <>
                <span>·</span>
                <span style={{ color: node.resolved ? "#059669" : "#b45309" }}>{node.resolved ? "Resolved" : "Open"}</span>
              </>
            )}
          </div>
          {!editOpen ? (
            <div className="ql-snow"><div className="ql-editor" dangerouslySetInnerHTML={{ __html: node.html }} /></div>
          ) : (
            <>
              <RTE value={editHtml} onChange={setEditHtml} />
              <div style={{ display: "flex", gap: 8 }}>
                <button style={S.smallBtn} onClick={async () => { await onEdit(node._id, editHtml); setEditOpen(false); }}>Save</button>
                <button style={S.smallBtn} onClick={() => setEditOpen(false)}>Cancel</button>
              </div>
            </>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button style={S.tinyBtn} onClick={() => setReplyOpen((v) => !v)}>Reply</button>
          <button style={S.tinyBtn} onClick={() => setEditOpen((v) => !v)}>Edit</button>
          <button style={S.tinyBtn} onClick={() => onToggleResolved(node._id, !!node.resolved)}>
            {node.resolved ? "Mark Unresolved" : "Mark Resolved"}
          </button>
          <button style={S.tinyBtn} onClick={() => onDelete(node._id)}>Delete</button>
        </div>
      </div>
      {replyOpen && (
        <div style={{ marginTop: 8 }}>
          <RTE value={replyHtml} onChange={setReplyHtml} placeholder="Your reply…" />
          <button style={S.primaryBtn} onClick={async () => { await onReply(node._id, replyHtml); setReplyHtml(""); setReplyOpen(false); }}>Post Reply</button>
        </div>
      )}
      {(node.children || []).map((c) => (
        <ThreadNode key={c._id} node={c} level={level + 1} onReply={onReply} onEdit={onEdit} onToggleResolved={onToggleResolved} onDelete={onDelete} />
      ))}
    </div>
  );
}

function NewPostForm({
  folders,
  postType,
  setPostType,
  postAudience,
  setPostAudience,
  postFolderIds,
  setPostFolderIds,
  postSummary,
  setPostSummary,
  postDetails,
  setPostDetails,
  formErrors,
  onSubmit,
}) {
  const toggleFolder = (id) => {
    setPostFolderIds((arr) => (arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]));
  };
  return (
    <div style={S.card}>
      <h2 style={{ marginTop: 0 }}>Create New Post</h2>
      <div style={S.formRow}>
        <label style={S.lbl}>Type</label>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={{ ...S.segmentBtn, ...(postType === "question" ? S.segmentActive : {}) }} onClick={() => setPostType("question")}>
            Question
          </button>
          <button style={{ ...S.segmentBtn, ...(postType === "note" ? S.segmentActive : {}) }} onClick={() => setPostType("note")}>
            Note
          </button>
        </div>
      </div>

      <div style={S.formRow}>
        <label style={S.lbl}>Post To</label>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <label style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
            <input type="checkbox" checked={postAudience.all} onChange={(e) => setPostAudience((a) => ({ ...a, all: e.target.checked }))} />
            Entire Class
          </label>
          <input
            style={S.input}
            placeholder="Optional: comma-separated user IDs"
            value={postAudience.individuals}
            onChange={(e) => setPostAudience((a) => ({ ...a, individuals: e.target.value }))}
          />
        </div>
        {formErrors.audience && <div style={S.errMsg}>{formErrors.audience}</div>}
      </div>

      <div style={S.formRow}>
        <label style={S.lbl}>Select Folders</label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {folders.map((f) => (
            <button key={f._id} style={{ ...S.chip, ...(postFolderIds.includes(f._id) ? S.chipOn : {}) }} onClick={() => toggleFolder(f._id)}>
              {f.name}
            </button>
          ))}
        </div>
        {formErrors.folders && <div style={S.errMsg}>{formErrors.folders}</div>}
      </div>

      <div style={S.formRow}>
        <label style={S.lbl}>Summary (≤100)</label>
        <input style={S.input} maxLength={100} value={postSummary} onChange={(e) => setPostSummary(e.target.value)} />
        {formErrors.summary && <div style={S.errMsg}>{formErrors.summary}</div>}
      </div>

      <div style={S.formRow}>
        <label style={S.lbl}>Details</label>
        <RTE value={postDetails} onChange={setPostDetails} />
        {formErrors.details && <div style={S.errMsg}>{formErrors.details}</div>}
      </div>

      <div>
        <button style={S.primaryBtn} onClick={onSubmit}>Create Post</button>
      </div>
    </div>
  );
}

function ManageFolders({ API, courseId, headers, folders, setFolders }) {
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");

  // NOTE: Using PATCH/DELETE on folders isn't explicitly listed, so we assume Manage Folders uses the same route
  // If your backend exposes: POST /api/courses/:courseId/pazza/folders  (add)
  // PATCH /api/courses/:courseId/pazza/folders/:id  (rename)
  // DELETE /api/courses/:courseId/pazza/folders/:id (delete)
  // Adjust below if your folder routes differ.

  const add = async () => {
    if (!name.trim()) return;
    const f = await apiPost(`${API}/api/courses/${courseId}/pazza/folders`, { name: name.trim() }, headers);
    setFolders([...(folders || []), f]);
    setName("");
  };
  const save = async (id) => {
    const f = await apiPatch(`${API}/api/courses/${courseId}/pazza/folders/${id}`, { name: editName.trim() }, headers);
    setFolders((arr) => arr.map((x) => (x._id === id ? f : x)));
    setEditingId(null);
  };
  const remove = async (id) => {
    if (!confirm("Delete folder?")) return;
    await apiDelete(`${API}/api/courses/${courseId}/pazza/folders/${id}`, headers);
    setFolders((arr) => arr.filter((x) => x._id !== id));
  };

  return (
    <div style={S.card}>
      <h2 style={{ marginTop: 0 }}>Manage Folders</h2>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <input style={S.input} placeholder="New folder name" value={name} onChange={(e) => setName(e.target.value)} />
        <button style={S.primaryBtn} onClick={add}>Add</button>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {(folders || []).map((f) => (
          <div key={f._id} style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {editingId === f._id ? (
              <>
                <input style={S.input} value={editName} onChange={(e) => setEditName(e.target.value)} />
                <button style={S.smallBtn} onClick={() => save(f._id)}>Save</button>
                <button style={S.smallBtn} onClick={() => setEditingId(null)}>Cancel</button>
              </>
            ) : (
              <>
                <div style={{ flex: 1 }}>{f.name}</div>
                <button style={S.smallBtn} onClick={() => { setEditingId(f._id); setEditName(f.name); }}>Rename</button>
                <button style={S.smallBtn} onClick={() => remove(f._id)}>Delete</button>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function RTE({ value, onChange, placeholder }) {
  const modules = useMemo(() => ({
    toolbar: [
      [{ header: [1, 2, 3, false] }],
      ["bold", "italic", "underline", "strike"],
      [{ list: "ordered" }, { list: "bullet" }],
      ["link"],
      ["clean"],
    ],
  }), []);
  return (
    <ReactQuill theme="snow" value={value} onChange={onChange} placeholder={placeholder} modules={modules} />
  );
}

/* ------------------------ Helpers ------------------------ */
export function bucketPosts(posts, now = new Date()) {
  const buckets = { Today: [], Yesterday: [], "Last Week": [], ...weekRanges(posts, now) };
  for (const p of posts) {
    const d = new Date(p.createdAt);a
    if (isSameDay(d, now)) buckets["Today"].push(p);
    else if (isYesterday(d, now)) buckets["Yesterday"].push(p);
    else if (isWithinLastWeek(d, now)) buckets["Last Week"].push(p);
    else {
      const label = labelForWeekOf(d);
      if (!buckets[label]) buckets[label] = [];
      buckets[label].push(p);
    }
  }
  // Remove empty groups and sort by recency of group label
  const nonEmpty = Object.entries(buckets)
    .filter(([, arr]) => arr.length)
    .sort((a, b) => groupKeyOrder(b[0]) - groupKeyOrder(a[0]));
  return Object.fromEntries(nonEmpty);
}

function weekRanges(posts, now) {
  // Precompute labels for any post week beyond last week
  const labels = new Set(posts.map((p) => labelForWeekOf(new Date(p.createdAt))));
  const out = {};
  labels.forEach((l) => (out[l] = []));
  return out;
}
function labelForWeekOf(d) {
  const monday = startOfWeek(d);
  const sunday = new Date(monday); sunday.setDate(sunday.getDate() + 6);
  return `Week of ${monday.toLocaleDateString()} – ${sunday.toLocaleDateString()}`;
}
function groupKeyOrder(label) {
  if (label === "Today") return 1e9;
  if (label === "Yesterday") return 1e9 - 1;
  if (label === "Last Week") return 1e9 - 2;
  // parse "Week of mm/dd/yyyy – mm/dd/yyyy" by start date
  const m = label.match(/Week of (.*) –/);
  if (!m) return 0;
  const d = new Date(m[1]);
  return d.getTime();
}
function startOfWeek(d) {
  const x = new Date(d);
  const day = x.getDay(); // 0 Sun ... 6 Sat
  const diff = (day + 6) % 7; // make Monday start
  x.setDate(x.getDate() - diff);
  x.setHours(0, 0, 0, 0);
  return x;
}
function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
function isYesterday(d, now) {
  const y = new Date(now); y.setDate(now.getDate() - 1);
  return isSameDay(d, y);
}
function isWithinLastWeek(d, now) {
  const x = new Date(now); x.setDate(now.getDate() - 7);
  return d > x && !isSameDay(d, now) && !isYesterday(d, now);
}
function timeAgo(iso) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  const w = Math.floor(d / 7);
  return `${w}w ago`;
}
function stripHtml(html = "") {
  return html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}
function buildTree(items) {
  const byId = new Map();
  const roots = [];
  (items || []).forEach((it) => byId.set(it._id, { ...it, children: [] }));
  byId.forEach((node) => {
    if (node.parentId && byId.has(node.parentId)) byId.get(node.parentId).children.push(node);
    else roots.push(node);
  });
  // sort children by createdAt ascending for conversation flow
  const sortTree = (arr) => arr.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)).forEach((n) => sortTree(n.children));
  sortTree(roots);
  return roots;
}

/* ------------------------ Minimal Styles ------------------------ */
const S = {
  appWrap: { fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto", color: "#111827" },
  topNav: { position: "fixed", top: 0, left: 0, right: 0, height: 56, background: "#ffffffcc", backdropFilter: "saturate(180%) blur(12px)", borderBottom: "1px solid #e5e7eb", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 12px", zIndex: 10 },
  bodyRow: { display: "flex", gap: 12, paddingTop: 56 },
  sidebar: { width: 220, borderRight: "1px solid #e5e7eb", height: "calc(100vh - 56px)", position: "sticky", top: 56, display: "flex", flexDirection: "column" },
  sidebarHeader: { padding: 12, fontWeight: 700, borderBottom: "1px solid #e5e7eb" },
  filterBtn: { textAlign: "left", padding: "8px 12px", border: "none", borderBottom: "1px solid #f3f4f6", background: "#fff", cursor: "pointer" },
  selected: { background: "#111827", color: "#fff" },
  sidebarFooter: { marginTop: "auto", borderTop: "1px solid #e5e7eb", padding: 12, display: "flex", flexDirection: "column", gap: 6 },
  statRow: { display: "flex", justifyContent: "space-between", fontSize: 13 },
  main: { flex: 1, padding: 12, minHeight: "calc(100vh - 56px)" },
  error: { background: "#fee2e2", color: "#991b1b", border: "1px solid #fecaca", padding: 8, borderRadius: 8, marginBottom: 8 },
  postListCol: { borderRight: "1px solid #e5e7eb", height: "calc(100vh - 64px)", overflow: "hidden" },
  listHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: 8, borderBottom: "1px solid #e5e7eb" },
  smallBtn: { padding: "6px 10px", borderRadius: 8, border: "1px solid #e5e7eb", background: "#fff", cursor: "pointer" },
  iconBtn: { padding: "6px 10px", borderRadius: 8, border: "1px solid #e5e7eb", background: "#fff", cursor: "pointer", fontSize: 18 },
  postPane: { overflow: "auto", height: "calc(100vh - 64px)" },
  empty: { padding: 16, color: "#6b7280" },
  accordion: { borderBottom: "1px solid #e5e7eb" },
  accordionHdr: { width: "100%", display: "flex", justifyContent: "space-between", padding: "8px 12px", background: "#f9fafb", border: "none", cursor: "pointer" },
  postItem: { width: "100%", textAlign: "left", display: "flex", flexDirection: "column", gap: 6, padding: 10, border: "none", borderBottom: "1px solid #f3f4f6", background: "#fff", cursor: "pointer" },
  selectedItem: { outline: "2px solid #111827", background: "#111827", color: "#fff" },
  roleTag: (type) => ({ display: "inline-block", fontSize: 12, padding: "2px 6px", borderRadius: 999, background: type === "note" ? "#e0f2fe" : "#eef2ff", color: "#1e3a8a" }),
  metaRow: { display: "flex", gap: 6, alignItems: "center", color: "#6b7280", fontSize: 12 },
  preview: { fontSize: 12, opacity: 0.85 },
  card: { border: "1px solid #e5e7eb", borderRadius: 12, padding: 12, background: "#fff" },
  grid2: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 },
  primaryBtn: { padding: "8px 12px", borderRadius: 8, border: "1px solid #111827", background: "#111827", color: "#fff", cursor: "pointer", marginTop: 8 },
  tinyBtn: { padding: "4px 8px", borderRadius: 8, border: "1px solid #e5e7eb", background: "#fff", cursor: "pointer", fontSize: 12 },
  formRow: { marginBottom: 12, display: "grid", gridTemplateColumns: "120px 1fr", gap: 12, alignItems: "start" },
  lbl: { fontSize: 13, color: "#374151", paddingTop: 6 },
  input: { width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid #e5e7eb" },
  segmentBtn: { padding: "6px 10px", borderRadius: 999, border: "1px solid #e5e7eb", background: "#fff", cursor: "pointer" },
  segmentActive: { background: "#111827", color: "#fff" },
  chip: { padding: "6px 10px", borderRadius: 999, border: "1px solid #e5e7eb", background: "#fff", cursor: "pointer" },
  chipOn: { background: "#111827", color: "#fff" },
  errMsg: { color: "#b91c1c", fontSize: 12, marginTop: 4 },
  answer: { border: "1px solid #f3f4f6", borderRadius: 8, padding: 8 },
  discussionRow: { display: "flex", justifyContent: "space-between", gap: 8, padding: 8, border: "1px solid #f3f4f6", borderRadius: 8, background: "#fafafa" },
};


/* ------------------------ Validation ------------------------ */
export function validateNewPost({ postType, postAudience, postFolderIds, postSummary, postDetails }) {
  const errs = {};
  if (!postType || !["question", "note"].includes(postType)) errs.type = "Pick Question or Note.";
  if (!postAudience?.all && !postAudience?.individuals?.trim()) errs.audience = "Choose Entire Class or list at least one individual.";
  if (!postFolderIds?.length) errs.folders = "Select at least one folder.";
  if (!postSummary?.trim()) errs.summary = "Summary is required.";
  if (postSummary?.trim()?.length > 100) errs.summary = "Summary must be ≤ 100 characters.";
  const plain = stripHtml(postDetails || "");
  if (!plain) errs.details = "Please add some details.";
  return errs;
}
