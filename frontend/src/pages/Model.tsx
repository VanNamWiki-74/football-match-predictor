import { useModel } from '../api'
import { fmtDate } from '../lib'
import type { ModelInfo } from '../types'
import { Card, CardTitle, ErrorBox, Loading } from '../components/ui'

const NAMES: Record<string, string> = {
  xgboost: 'XGBoost', lightgbm: 'LightGBM', logreg: 'Logistic Regression',
  xgboost_draw: 'XGBoost + luật chọn Hoà', lightgbm_draw: 'LightGBM + luật chọn Hoà', logreg_draw: 'Logistic Regression + luật chọn Hoà',
  baseline_home: 'Baseline: tỉ lệ lịch sử / luôn đoán chủ nhà',
}
const CLASSES = ['Chủ thắng', 'Hoà', 'Khách thắng']

export default function ModelPage() {
  const { data, error, isLoading } = useModel()
  return (
    <div className="flex flex-col gap-5 md:gap-[22px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Mô hình dự đoán</h1>
          <p className="sub mt-2 max-w-[620px] text-sm leading-relaxed">Cách mô hình được huấn luyện và đánh giá, công khai để người xem biết dự đoán đến từ đâu.</p>
        </div>
        {data?.available && (
          <div className="flex flex-wrap gap-2">
            <span className="badge text-white">{data.name} · {data.version}</span>
            <span className="badge">Huấn luyện {fmtDate(data.trained_at!)}</span>
          </div>
        )}
      </div>
      {isLoading && <Loading />}
      {error && <ErrorBox error={error} />}
      {data && !data.available && (
        <Card className="p-8 text-secondary">Chưa có mô hình nào được đăng ký. Chạy <code className="text-white">python -m app.ml.train --register</code> trong thư mục backend.</Card>
      )}
      {data?.available && data.details && <Body d={data.details} />}
    </div>
  )
}

function Body({ d }: { d: NonNullable<ModelInfo['details']> }) {
  const t = d.test
  const baseline = d.comparison.baseline_home
  const cm = d.confusion_matrix
  const maxImp = d.feature_importance[0]?.value || 1
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        <Kpi label="Accuracy (1X2)" value={`${(t.accuracy * 100).toFixed(1)}%`} sub={baseline ? `Baseline chủ nhà thắng: ${(baseline.accuracy * 100).toFixed(1)}%` : undefined} />
        <Kpi label="Macro F1" value={t.f1_macro.toFixed(3)} sub={d.test_argmax ? `Trước khi thêm luật chọn Hoà: ${d.test_argmax.f1_macro.toFixed(3)}` : 'Trung bình 3 lớp'} />
        <Kpi label="Log loss" value={t.log_loss.toFixed(3)} sub="Càng thấp càng tốt" />
        <Kpi label="Brier score" value={t.brier.toFixed(3)} sub="Độ chuẩn của xác suất" />
        <Kpi label="MAE số bàn (Poisson)" value={d.poisson.mae.toFixed(2)} sub={`Dixon-Coles ρ = ${d.poisson.rho.toFixed(3)}`} />
      </div>

      <Card className="overflow-hidden">
        <div className="px-6 pb-3 pt-5"><h2 className="h2">So sánh các mô hình</h2><p className="sub mt-1.5">Cùng bộ feature, kiểm thử trên mùa {d.dataset.test_season}</p></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-[13px]">
            <thead className="bg-raised text-[11px] text-secondary">
              <tr><th className="px-6 py-2.5 text-left font-semibold">Mô hình</th><th className="px-4 text-right font-semibold">Accuracy</th><th className="px-4 text-right font-semibold">Macro F1</th><th className="px-4 text-right font-semibold">Log loss</th><th className="px-6 text-right font-semibold">Brier</th></tr>
            </thead>
            <tbody>
              {Object.entries(d.comparison).map(([k, r]) => {
                const chosen = d.decision ? k === d.decision.key : r.log_loss === t.log_loss && k !== 'baseline_home'
                return (
                  <tr key={k} className="border-t border-line">
                    <td className="px-6 py-3 font-semibold">{NAMES[k] ?? k}{chosen && <span className="ml-2.5 rounded-full bg-white px-2 py-0.5 text-[11px] text-black">Đang dùng</span>}</td>
                    <td className="px-4 text-right">{(r.accuracy * 100).toFixed(1)}%</td>
                    <td className="px-4 text-right">{r.f1_macro.toFixed(3)}</td>
                    <td className="px-4 text-right">{r.log_loss.toFixed(4)}</td>
                    <td className="px-6 text-right">{r.brier.toFixed(4)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="flex flex-wrap items-start gap-5 md:gap-[22px]">
        <Card className="min-w-0 flex-[1_1_380px] p-6">
          <CardTitle title="Ma trận nhầm lẫn" sub={`${d.dataset.n_test.toLocaleString('vi-VN')} trận kiểm thử · hàng: thực tế, cột: dự đoán`} />
          <div className="grid grid-cols-[90px_repeat(3,minmax(0,1fr))] gap-1.5 text-xs">
            <span />
            {CLASSES.map((c) => <span key={c} className="text-center text-secondary">{c}</span>)}
            {cm.map((row, r) => {
              const total = row.reduce((a, b) => a + b, 0) || 1
              return [
                <span key={`l${r}`} className="flex items-center text-secondary">{CLASSES[r]}</span>,
                ...row.map((v, c) => {
                  const share = v / total
                  return (
                    <span key={`${r}${c}`} className={`flex h-14 items-center justify-center rounded-lg text-base font-bold ${r === c ? 'outline outline-1 outline-white' : ''}`}
                      style={{ background: `rgba(255,255,255,${(0.06 + share * 0.9).toFixed(2)})`, color: share > 0.45 ? '#0B0B0B' : '#fff' }}>
                      {v}
                    </span>
                  )
                }),
              ]
            })}
          </div>
          {d.decision ? (
            <p className="sub mt-3.5 leading-relaxed">
              Hoà hiếm khi là kết quả có xác suất cao nhất, nên nếu chỉ chọn xác suất lớn nhất thì mô hình gần như không bao giờ đoán Hoà
              {d.confusion_matrix_argmax && <> ({d.confusion_matrix_argmax[1][1]} trận hoà đoán đúng)</>}. Kết quả cuối được chọn theo xác suất nhân trọng số
              (Chủ nhà × {d.decision.weights[0]}, Hoà × {d.decision.weights[1]}, Khách × {d.decision.weights[2]}), tinh chỉnh trên mùa validation để tăng Macro F1. Xác suất hiển thị không đổi.
            </p>
          ) : (
            <p className="sub mt-3.5 leading-relaxed">Hoà là kết quả khó dự đoán nhất: mô hình hiếm khi chọn hoà là khả năng cao nhất.</p>
          )}
        </Card>

        <Card className="min-w-0 flex-[1_1_380px] p-6">
          <CardTitle title="Biểu đồ hiệu chỉnh (calibration)" sub="Xác suất chủ nhà thắng dự đoán so với tần suất thực tế" />
          <Calibration points={d.calibration} />
        </Card>
      </div>

      <div className="flex flex-wrap items-start gap-5 md:gap-[22px]">
        <Card className="min-w-0 flex-[999_1_480px] p-6">
          <CardTitle title="Mức độ quan trọng của feature" sub="Trung bình |SHAP| trên tập kiểm thử" />
          {d.feature_importance.slice(0, 12).map((f) => (
            <div key={f.feature} className="grid grid-cols-[minmax(150px,240px)_minmax(0,1fr)_52px] items-center gap-3 py-1.5 text-[13px]">
              <span>{f.label}</span>
              <div className="h-2 overflow-hidden rounded bg-bg"><span className="block h-full rounded bg-white" style={{ width: `${(f.value / maxImp) * 100}%` }} /></div>
              <span className="text-right text-secondary">{f.value.toFixed(3)}</span>
            </div>
          ))}
        </Card>
        <Card className="min-w-0 flex-[1_1_300px] p-6">
          <CardTitle title="Dữ liệu huấn luyện" />
          {[
            ['Nguồn', d.dataset.source],
            ['Giải đấu', d.dataset.leagues.join(', ')],
            ['Mùa huấn luyện', d.dataset.train_seasons],
            ['Mùa kiểm thử', d.dataset.test_season],
            ['Số trận huấn luyện', d.dataset.n_train.toLocaleString('vi-VN')],
            ['Số feature', String(d.dataset.n_features)],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-t border-line-soft py-2.5 text-[13px]"><span className="text-secondary">{k}</span><span className="text-right font-semibold">{v}</span></div>
          ))}
          <p className="sub mt-3 leading-relaxed">Mọi feature chỉ tính từ dữ liệu trước thời điểm trận đấu để tránh rò rỉ dữ liệu.</p>
        </Card>
      </div>
    </>
  )
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-5 py-4">
      <span className="sub">{label}</span>
      <b className="mb-1 mt-1.5 block text-[30px] font-bold leading-none tracking-tight">{value}</b>
      {sub && <span className="sub">{sub}</span>}
    </div>
  )
}

function Calibration({ points }: { points: { predicted: number; observed: number; n: number }[] }) {
  const L = 40, R = 310, T = 10, B = 220
  const x = (v: number) => L + v * (R - L)
  const y = (v: number) => B - v * (B - T)
  return (
    <>
      <svg viewBox="0 0 320 260" role="img" aria-label="Điểm hiệu chỉnh so với đường chéo hoàn hảo" className="block h-auto w-full">
        <rect x={L} y={T} width={R - L} height={B - T} fill="none" stroke="#2B2B2B" />
        <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke="#555555" strokeDasharray="5 5" />
        <polyline points={points.map((p) => `${x(p.predicted)},${y(p.observed)}`).join(' ')} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
        {points.map((p, i) => <circle key={i} cx={x(p.predicted)} cy={y(p.observed)} r="3.5" fill="#fff" />)}
        <g fill="#858585" fontFamily="Inter" fontSize="11">
          <text x="32" y="238">0</text><text x="292" y="238">1.0</text><text x="120" y="254">Xác suất dự đoán</text><text x="14" y="16">1.0</text>
        </g>
      </svg>
      <div className="mt-2 flex gap-4 text-xs text-secondary">
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-white" />Mô hình</span>
        <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-[#555555]" />Hiệu chỉnh hoàn hảo</span>
      </div>
    </>
  )
}
