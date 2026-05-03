from flask import Flask, render_template, request, jsonify
import numpy as np
from scipy.optimize import curve_fit
import json
import os
from datetime import datetime

app = Flask(__name__)

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data')
HISTORY_FILE = os.path.join(DATA_DIR, 'history.json')

if not os.path.exists(DATA_DIR):
    os.makedirs(DATA_DIR)

if not os.path.exists(HISTORY_FILE):
    with open(HISTORY_FILE, 'w', encoding='utf-8') as f:
        json.dump([], f)

def linear_func(x, a, b):
    return a * x + b

def exponential_func(x, a, b):
    return a * np.exp(b * x)

def calculate_r2(y_true, y_pred):
    ss_res = np.sum((y_true - y_pred) ** 2)
    ss_tot = np.sum((y_true - np.mean(y_true)) ** 2)
    
    if ss_tot == 0:
        return 0.0
    
    r2 = 1 - (ss_res / ss_tot)
    
    if np.isnan(r2) or np.isinf(r2):
        return 0.0
    
    return float(r2)

def parse_csv_data(csv_text):
    lines = csv_text.strip().split('\n')
    x_data = []
    y_data = []
    skipped_lines = []
    
    for line_num, line in enumerate(lines, 1):
        line = line.strip()
        if not line:
            skipped_lines.append(f"第 {line_num} 行（空行）")
            continue
        
        parts = line.split(',')
        if len(parts) != 2:
            skipped_lines.append(f"第 {line_num} 行（格式错误）")
            continue
        
        try:
            x = float(parts[0].strip())
            y = float(parts[1].strip())
            x_data.append(x)
            y_data.append(y)
        except ValueError:
            skipped_lines.append(f"第 {line_num} 行（非数字，可能是表头）")
            continue
    
    if len(x_data) < 2:
        raise ValueError(f"有效数据不足（仅 {len(x_data)} 组），至少需要2组有效数据。已跳过：{', '.join(skipped_lines) if skipped_lines else '无'}")
    
    return np.array(x_data), np.array(y_data), skipped_lines

def perform_fit(x_data, y_data, fit_type):
    n_points = len(x_data)
    
    if n_points < 2:
        return {'success': False, 'error': f"数据点不足（{n_points} 个），至少需要 2 个数据点进行拟合"}
    
    if fit_type == 'linear':
        try:
            popt, pcov = curve_fit(linear_func, x_data, y_data)
            y_pred = linear_func(x_data, *popt)
            r2 = calculate_r2(y_data, y_pred)
            
            a, b = popt
            
            if np.isnan(a) or np.isnan(b) or np.isinf(a) or np.isinf(b):
                return {'success': False, 'error': "拟合结果异常，参数为 NaN 或 Inf"}
            
            equation = f"y = {a:.4f}x + {b:.4f}" if b >= 0 else f"y = {a:.4f}x - {abs(b):.4f}"
            
            return {
                'success': True,
                'fit_type': 'linear',
                'parameters': {'a': float(a), 'b': float(b)},
                'r2': float(r2),
                'equation': equation,
                'x_data': x_data.tolist(),
                'y_data': y_data.tolist()
            }
        except Exception as e:
            return {'success': False, 'error': f"线性拟合失败: {str(e)}"}
    
    elif fit_type == 'exponential':
        try:
            if np.any(y_data <= 0):
                return {'success': False, 'error': "指数拟合要求所有 y 值必须大于 0（因为 e^x 始终为正）"}
            
            popt, pcov = curve_fit(exponential_func, x_data, y_data, p0=[1.0, 0.1], maxfev=5000)
            y_pred = exponential_func(x_data, *popt)
            r2 = calculate_r2(y_data, y_pred)
            
            a, b = popt
            
            if np.isnan(a) or np.isnan(b) or np.isinf(a) or np.isinf(b):
                return {'success': False, 'error': "拟合结果异常，参数为 NaN 或 Inf"}
            
            equation = f"y = {a:.4f}e^({b:.4f}x)"
            
            return {
                'success': True,
                'fit_type': 'exponential',
                'parameters': {'a': float(a), 'b': float(b)},
                'r2': float(r2),
                'equation': equation,
                'x_data': x_data.tolist(),
                'y_data': y_data.tolist()
            }
        except Exception as e:
            return {'success': False, 'error': f"指数拟合失败: {str(e)}"}
    
    else:
        return {'success': False, 'error': '不支持的拟合类型'}

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/fit', methods=['POST'])
def api_fit():
    try:
        data = request.get_json()
        if not data:
            return jsonify({'success': False, 'error': '未收到数据'})
        
        csv_text = data.get('csv_data', '')
        fit_type = data.get('fit_type', 'linear')
        
        if not csv_text.strip():
            return jsonify({'success': False, 'error': '请输入CSV数据'})
        
        x_data, y_data, skipped_lines = parse_csv_data(csv_text)
        result = perform_fit(x_data, y_data, fit_type)
        
        if result.get('success') and skipped_lines:
            result['warning'] = f"已跳过 {len(skipped_lines)} 行：{', '.join(skipped_lines[:5])}{'...' if len(skipped_lines) > 5 else ''}"
        
        return jsonify(result)
    
    except ValueError as e:
        return jsonify({'success': False, 'error': str(e)})
    except Exception as e:
        return jsonify({'success': False, 'error': f"服务器错误: {str(e)}"})

@app.route('/api/history', methods=['GET'])
def get_history():
    try:
        with open(HISTORY_FILE, 'r', encoding='utf-8') as f:
            history = json.load(f)
        
        history.sort(key=lambda x: x.get('created_at', ''), reverse=True)
        return jsonify({'success': True, 'history': history})
    except Exception as e:
        return jsonify({'success': False, 'error': f"读取历史记录失败: {str(e)}"})

def normalize_csv(csv_text):
    if not csv_text:
        return ''
    lines = csv_text.strip().split('\n')
    normalized_lines = []
    for line in lines:
        line = line.strip()
        if line:
            parts = line.split(',')
            if len(parts) == 2:
                try:
                    x = float(parts[0].strip())
                    y = float(parts[1].strip())
                    normalized_lines.append(f"{x},{y}")
                except ValueError:
                    continue
    return '\n'.join(sorted(normalized_lines))

def is_duplicate_history(history, new_record):
    new_csv = new_record.get('csv_data', '')
    new_fit_type = new_record.get('fit_type', '')
    
    normalized_new_csv = normalize_csv(new_csv)
    if not normalized_new_csv:
        return False
    
    for record in history:
        existing_csv = record.get('csv_data', '')
        existing_fit_type = record.get('fit_type', '')
        
        if existing_fit_type == new_fit_type:
            normalized_existing_csv = normalize_csv(existing_csv)
            if normalized_existing_csv == normalized_new_csv:
                return True
    
    return False

@app.route('/api/history', methods=['POST'])
def save_history():
    try:
        data = request.get_json()
        if not data:
            return jsonify({'success': False, 'error': '未收到数据'})
        
        with open(HISTORY_FILE, 'r', encoding='utf-8') as f:
            history = json.load(f)
        
        new_record = {
            'fit_type': data.get('fit_type'),
            'csv_data': data.get('csv_data')
        }
        
        if is_duplicate_history(history, new_record):
            return jsonify({
                'success': False, 
                'error': '该数据已在历史记录中，无需重复保存',
                'is_duplicate': True
            })
        
        record = {
            'id': datetime.now().strftime('%Y%m%d%H%M%S%f'),
            'fit_type': data.get('fit_type'),
            'fit_type_name': '线性回归' if data.get('fit_type') == 'linear' else '指数拟合',
            'equation': data.get('equation'),
            'r2': data.get('r2'),
            'parameters': data.get('parameters'),
            'x_data': data.get('x_data'),
            'y_data': data.get('y_data'),
            'csv_data': data.get('csv_data'),
            'created_at': datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        }
        
        history.append(record)
        
        with open(HISTORY_FILE, 'w', encoding='utf-8') as f:
            json.dump(history, f, ensure_ascii=False, indent=2)
        
        return jsonify({'success': True, 'record': record})
    except Exception as e:
        return jsonify({'success': False, 'error': f"保存历史记录失败: {str(e)}"})

@app.route('/api/history/<record_id>', methods=['DELETE'])
def delete_history(record_id):
    try:
        with open(HISTORY_FILE, 'r', encoding='utf-8') as f:
            history = json.load(f)
        
        original_length = len(history)
        history = [r for r in history if r.get('id') != record_id]
        
        if len(history) == original_length:
            return jsonify({'success': False, 'error': '未找到该记录'})
        
        with open(HISTORY_FILE, 'w', encoding='utf-8') as f:
            json.dump(history, f, ensure_ascii=False, indent=2)
        
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'success': False, 'error': f"删除历史记录失败: {str(e)}"})

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
