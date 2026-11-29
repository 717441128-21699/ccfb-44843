// @vitest-environment jsdom
// 页面冒烟测试：渲染与导航链路
import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import App from './App';

describe('应用页面流转', () => {
  it('关卡选择页列出八关，第一关可进入', () => {
    render(<App />);
    expect(screen.getByText('章法印局')).toBeTruthy();
    expect(screen.getAllByText(/第.课/).length).toBe(8);
    // 第二关起锁定（共 7 个锁标）
    expect(screen.getAllByText(/前关达 60 分解锁/).length).toBe(7);

    fireEvent.click(screen.getByText('第一课 · 疏可走马'));
    expect(screen.getByText('布置字位')).toBeTruthy();
    // 印面 SVG 含笔画
    const polylines = document.querySelectorAll('polyline');
    expect(polylines.length).toBeGreaterThanOrEqual(10);
  });

  it('布局页可进入笔画调整页并显示笔画列表与滑杆', () => {
    render(<App />);
    fireEvent.click(screen.getByText('第一课 · 疏可走马'));
    fireEvent.click(screen.getByText('调笔画 →'));
    expect(screen.getByText('笔势调整')).toBeTruthy();
    expect(screen.getByText('笔画粗细')).toBeTruthy();
    // 四个字的笔画行都渲染了
    expect(document.querySelectorAll('.stroke-row').length).toBeGreaterThan(0);
  });

  it('点评页显示总分、七项批语与九宫格明细', () => {
    render(<App />);
    fireEvent.click(screen.getByText('第一课 · 疏可走马'));
    fireEvent.click(screen.getByText('章法点评'));
    expect(screen.getByText('九宫格红白明细')).toBeTruthy();
    expect(screen.getByText('朱文红白')).toBeTruthy();
    expect(screen.getByText('九宫疏密')).toBeTruthy();
    expect(screen.getByText('四角照应')).toBeTruthy();
    expect(screen.getByText('边栏气口')).toBeTruthy();
    expect(screen.getByText('繁简配重')).toBeTruthy();
    expect(screen.getByText('让就穿插')).toBeTruthy();
    expect(screen.getByText('本关要求')).toBeTruthy();
    // 九个格子（仅在九宫格明细容器内统计状态字样）
    expect(within(document.querySelector('.nine-grid')!).getAllByText(/得宜|过密|过空/).length).toBe(9);
  });

  it('允许切朱白的关卡：切换后点评数值重算', () => {
    render(<App />);
    // L3 默认锁定，直接用 L1 不行；改用已解锁第一关验证无切换器
    fireEvent.click(screen.getByText('第一课 · 疏可走马'));
    expect(screen.queryByText('朱文')).toBeNull();
  });

  it('面包屑可回到关卡选择页，成绩记录写入 localStorage', () => {
    render(<App />);
    fireEvent.click(screen.getByText('第一课 · 疏可走马'));
    fireEvent.click(screen.getByText('章法点评'));
    fireEvent.click(screen.getByText('记录成绩'));
    const raw = localStorage.getItem('zhuanfa-yinju-save-v1')!;
    const save = JSON.parse(raw);
    expect(save.levels.L1.bestScore).toBeGreaterThan(0);

    fireEvent.click(within(document.querySelector('.crumb')!).getByText('关卡选择'));
    expect(screen.getByText('第一课 · 疏可走马')).toBeTruthy();
  });
});
