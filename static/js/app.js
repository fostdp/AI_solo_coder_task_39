let chart = null;
let currentFitResult = null;
let originalParams = null;
let showComparisonMode = false;
let allHistoryRecords = [];
let selectedHistoryIds = new Set();

const linearExampleData = `1,2.5
2,4.8
3,7.2
4,9.5
5,12.1
6,14.3
7,16.8
8,19.2
9,21.5
10,24.0`;

const exponentialExampleData = `1,3.2
2,4.5
3,6.8
4,10.2
5,15.3
6,23.1
7,34.8
8,52.4
9,79.1
10,119.2`;

document.addEventListener('DOMContentLoaded', function() {
    initChart();
    bindEvents();
    loadHistory();
    setDefaultDates();
});

function setDefaultDates() {
    const today = new Date();
    const lastMonth = new Date();
    lastMonth.setMonth(lastMonth.getMonth() - 1);
    
    document.getElementById('filterStartDate').value = formatDate(lastMonth);
    document.getElementById('filterEndDate').value = formatDate(today);
}

function formatDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function initChart() {
    const ctx = document.getElementById('fitChart').getContext('2d');
    
    chart = new Chart(ctx, {
        type: 'scatter',
        data: {
            datasets: [
                {
                    label: '原始数据',
                    data: [],
                    backgroundColor: 'rgba(59, 130, 246, 0.8)',
                    borderColor: 'rgba(59, 130, 246, 1)',
                    pointRadius: 6,
                    pointHoverRadius: 8,
                    showLine: false,
                    order: 1
                },
                {
                    label: '机器计算曲线',
                    data: [],
                    borderColor: 'rgba(59, 130, 246, 0.9)',
                    borderWidth: 3,
                    pointRadius: 0,
                    showLine: true,
                    fill: false,
                    tension: 0.1,
                    order: 3,
                    hidden: false
                },
                {
                    label: '手动调整曲线',
                    data: [],
                    borderColor: 'rgba(239, 68, 68, 0.9)',
                    borderWidth: 3,
                    pointRadius: 0,
                    showLine: true,
                    fill: false,
                    tension: 0.1,
                    order: 2,
                    hidden: true
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'top',
                    labels: {
                        usePointStyle: true,
                        padding: 20,
                        font: {
                            size: 14
                        }
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(0, 0, 0, 0.8)',
                    titleFont: {
                        size: 14
                    },
                    bodyFont: {
                        size: 13
                    },
                    padding: 12,
                    callbacks: {
                        label: function(context) {
                            return `x: ${context.parsed.x.toFixed(4)}, y: ${context.parsed.y.toFixed(4)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: 'linear',
                    position: 'bottom',
                    title: {
                        display: true,
                        text: 'X 轴',
                        font: {
                            size: 14,
                            weight: 'bold'
                        }
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    },
                    ticks: {
                        font: {
                            size: 12
                        }
                    }
                },
                y: {
                    title: {
                        display: true,
                        text: 'Y 轴',
                        font: {
                            size: 14,
                            weight: 'bold'
                        }
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    },
                    ticks: {
                        font: {
                            size: 12
                        }
                    }
                }
            },
            interaction: {
                mode: 'nearest',
                intersect: false
            }
        }
    });
}

function bindEvents() {
    document.getElementById('fitBtn').addEventListener('click', performFit);
    document.getElementById('exampleBtn').addEventListener('click', loadExampleData);
    document.getElementById('clearBtn').addEventListener('click', clearAll);
    document.getElementById('saveHistoryBtn').addEventListener('click', saveToHistory);
    document.getElementById('refreshHistoryBtn').addEventListener('click', loadHistory);
    
    document.querySelectorAll('input[name="fitType"]').forEach(radio => {
        radio.addEventListener('change', function() {
            if (document.getElementById('csvInput').value.trim()) {
                loadExampleDataForFitType();
            }
        });
    });

    bindManualAdjustEvents();
    bindHistoryFilterEvents();
}

function bindManualAdjustEvents() {
    const paramAInput = document.getElementById('manualParamA');
    const paramBInput = document.getElementById('manualParamB');
    
    paramAInput.addEventListener('input', function() {
        updateCurveFromManualParams();
    });
    
    paramBInput.addEventListener('input', function() {
        updateCurveFromManualParams();
    });

    document.getElementById('decreaseABtn').addEventListener('click', function() {
        adjustParam('a', -0.1);
    });
    
    document.getElementById('increaseABtn').addEventListener('click', function() {
        adjustParam('a', 0.1);
    });
    
    document.getElementById('decreaseBBtn').addEventListener('click', function() {
        adjustParam('b', -0.1);
    });
    
    document.getElementById('increaseBBtn').addEventListener('click', function() {
        adjustParam('b', 0.1);
    });

    document.getElementById('resetParamsBtn').addEventListener('click', resetParamsToOriginal);
    document.getElementById('showBothCurvesBtn').addEventListener('click', toggleComparisonMode);
}

function bindHistoryFilterEvents() {
    document.getElementById('selectAllHistory').addEventListener('change', function(e) {
        const isChecked = e.target.checked;
        const checkboxes = document.querySelectorAll('.history-checkbox');
        
        checkboxes.forEach(cb => {
            cb.checked = isChecked;
            if (isChecked) {
                selectedHistoryIds.add(cb.value);
            } else {
                selectedHistoryIds.delete(cb.value);
            }
        });
        
        updateSelectedCount();
    });

    document.getElementById('filterStartDate').addEventListener('change', filterHistoryByDate);
    document.getElementById('filterEndDate').addEventListener('change', filterHistoryByDate);

    document.getElementById('exportPdfBtn').addEventListener('click', exportPdfReport);
}

function getFitType() {
    const radios = document.querySelectorAll('input[name="fitType"]');
    for (const radio of radios) {
        if (radio.checked) {
            return radio.value;
        }
    }
    return 'linear';
}

function loadExampleDataForFitType() {
    const fitType = getFitType();
    const example = fitType === 'linear' ? linearExampleData : exponentialExampleData;
    document.getElementById('csvInput').value = example;
}

function loadExampleData() {
    loadExampleDataForFitType();
    showMessage('已加载示例数据，点击"开始拟合"查看结果', 'success');
}

function clearAll() {
    document.getElementById('csvInput').value = '';
    document.getElementById('resultSection').classList.add('hidden');
    document.getElementById('manualAdjustSection').classList.add('hidden');
    document.getElementById('errorSection').classList.add('hidden');
    document.getElementById('chartPlaceholder').classList.remove('hidden');
    document.getElementById('comparisonInfo').classList.add('hidden');
    
    if (chart) {
        chart.data.datasets[0].data = [];
        chart.data.datasets[1].data = [];
        chart.data.datasets[2].data = [];
        chart.data.datasets[2].hidden = true;
        chart.update();
    }
    
    currentFitResult = null;
    originalParams = null;
    showComparisonMode = false;
}

function setLoadingState(isLoading) {
    const fitBtn = document.getElementById('fitBtn');
    const fitBtnText = document.getElementById('fitBtnText');
    const fitBtnLoading = document.getElementById('fitBtnLoading');
    
    fitBtn.disabled = isLoading;
    
    if (isLoading) {
        fitBtnText.textContent = '拟合中...';
        fitBtnLoading.classList.remove('hidden');
    } else {
        fitBtnText.textContent = '开始拟合';
        fitBtnLoading.classList.add('hidden');
    }
}

function showError(message) {
    document.getElementById('errorMessage').textContent = message;
    document.getElementById('errorSection').classList.remove('hidden');
    document.getElementById('resultSection').classList.add('hidden');
    document.getElementById('manualAdjustSection').classList.add('hidden');
}

function hideError() {
    document.getElementById('errorSection').classList.add('hidden');
}

function showMessage(message, type = 'info') {
    const toast = document.getElementById('saveSuccessToast');
    
    if (type === 'success') {
        toast.classList.remove('bg-green-500', 'bg-red-500', 'bg-blue-500');
        toast.classList.add('bg-green-500');
        toast.querySelector('span').textContent = message;
        toast.classList.remove('translate-y-20', 'opacity-0');
        
        setTimeout(() => {
            toast.classList.add('translate-y-20', 'opacity-0');
        }, 3000);
    }
}

function isNaNOrInvalid(value) {
    return value === null || value === undefined || isNaN(value) || !isFinite(value);
}

function formatR2(r2) {
    if (isNaNOrInvalid(r2)) {
        return '无效';
    }
    return r2.toFixed(6);
}

function formatParam(value) {
    if (isNaNOrInvalid(value)) {
        return '无效';
    }
    return value.toFixed(6);
}

function linearFunc(x, a, b) {
    return a * x + b;
}

function exponentialFunc(x, a, b) {
    return a * Math.exp(b * x);
}

function generateFitCurve(xData, yData, fitType, params) {
    const xMin = Math.min(...xData);
    const xMax = Math.max(...xData);
    const range = xMax - xMin;
    const xStart = xMin - range * 0.1;
    const xEnd = xMax + range * 0.1;
    
    const numPoints = 200;
    const curveData = [];
    
    for (let i = 0; i < numPoints; i++) {
        const x = xStart + (xEnd - xStart) * i / (numPoints - 1);
        let y;
        
        if (fitType === 'linear') {
            y = linearFunc(x, params.a, params.b);
        } else {
            y = exponentialFunc(x, params.a, params.b);
        }
        
        curveData.push({ x: x, y: y });
    }
    
    return curveData;
}

function updateChart(xData, yData, fitType, params, manualParams = null) {
    const scatterData = xData.map((x, i) => ({ x: x, y: yData[i] }));
    const originalCurveData = generateFitCurve(xData, yData, fitType, params);
    
    chart.data.datasets[0].data = scatterData;
    chart.data.datasets[1].data = originalCurveData;
    chart.data.datasets[1].label = '机器计算曲线';
    
    if (manualParams && showComparisonMode) {
        const manualCurveData = generateFitCurve(xData, yData, fitType, manualParams);
        chart.data.datasets[2].data = manualCurveData;
        chart.data.datasets[2].hidden = false;
    } else {
        chart.data.datasets[2].hidden = true;
    }
    
    chart.update();
    document.getElementById('chartPlaceholder').classList.add('hidden');
}

function initManualAdjust(params, fitType, xData, yData) {
    originalParams = { ...params };
    
    const paramAInput = document.getElementById('manualParamA');
    const paramBInput = document.getElementById('manualParamB');
    
    paramAInput.value = params.a;
    paramBInput.value = params.b;
    
    updateStepSizeDisplay();
    
    document.getElementById('manualAdjustSection').classList.remove('hidden');
}

function updateStepSizeDisplay() {
    const paramA = parseFloat(document.getElementById('manualParamA').value) || 0;
    const paramB = parseFloat(document.getElementById('manualParamB').value) || 0;
    
    const stepA = Math.abs(paramA) * 0.1;
    const stepB = Math.abs(paramB) * 0.1;
    
    document.getElementById('stepSizeA').textContent = stepA.toExponential(2);
    document.getElementById('stepSizeB').textContent = stepB.toExponential(2);
}

function adjustParam(paramName, percentage) {
    const input = paramName === 'a' ? 
        document.getElementById('manualParamA') : 
        document.getElementById('manualParamB');
    
    let currentValue = parseFloat(input.value) || 0;
    
    if (currentValue === 0) {
        currentValue = percentage > 0 ? 0.1 : -0.1;
    } else {
        const step = Math.abs(currentValue) * percentage;
        currentValue += step;
    }
    
    input.value = currentValue;
    updateCurveFromManualParams();
    updateStepSizeDisplay();
}

function updateCurveFromManualParams() {
    if (!currentFitResult || !originalParams) return;
    
    const paramA = parseFloat(document.getElementById('manualParamA').value);
    const paramB = parseFloat(document.getElementById('manualParamB').value);
    
    if (isNaN(paramA) || isNaN(paramB)) return;
    
    const manualParams = { a: paramA, b: paramB };
    const fitType = currentFitResult.fit_type;
    const xData = currentFitResult.x_data;
    const yData = currentFitResult.y_data;
    
    updateManualEquationDisplay(manualParams, fitType);
    
    if (showComparisonMode) {
        updateChart(xData, yData, fitType, originalParams, manualParams);
    } else {
        updateChart(xData, yData, fitType, manualParams, null);
    }
    
    updateStepSizeDisplay();
}

function updateManualEquationDisplay(params, fitType) {
    let equation;
    if (fitType === 'linear') {
        equation = params.b >= 0 ? 
            `y = ${params.a.toFixed(4)}x + ${params.b.toFixed(4)}` :
            `y = ${params.a.toFixed(4)}x - ${Math.abs(params.b).toFixed(4)}`;
    } else {
        equation = `y = ${params.a.toFixed(4)}e^(${params.b.toFixed(4)}x)`;
    }
    
    document.getElementById('equationDisplay').textContent = equation;
}

function resetParamsToOriginal() {
    if (!originalParams) return;
    
    document.getElementById('manualParamA').value = originalParams.a;
    document.getElementById('manualParamB').value = originalParams.b;
    
    updateCurveFromManualParams();
    updateStepSizeDisplay();
    
    if (currentFitResult) {
        document.getElementById('r2Display').textContent = formatR2(currentFitResult.r2);
        document.getElementById('paramADisplay').textContent = formatParam(originalParams.a);
        document.getElementById('paramBDisplay').textContent = formatParam(originalParams.b);
        document.getElementById('equationDisplay').textContent = currentFitResult.equation;
    }
    
    showMessage('已重置为机器计算值', 'success');
}

function toggleComparisonMode() {
    showComparisonMode = !showComparisonMode;
    
    const btn = document.getElementById('showBothCurvesBtn');
    const info = document.getElementById('comparisonInfo');
    
    if (showComparisonMode) {
        btn.textContent = '隐藏对比曲线';
        btn.classList.remove('bg-blue-100', 'text-blue-700');
        btn.classList.add('bg-yellow-100', 'text-yellow-700');
        info.classList.remove('hidden');
    } else {
        btn.textContent = '显示对比曲线';
        btn.classList.remove('bg-yellow-100', 'text-yellow-700');
        btn.classList.add('bg-blue-100', 'text-blue-700');
        info.classList.add('hidden');
    }
    
    updateCurveFromManualParams();
}

function displayResults(result) {
    document.getElementById('resultSection').classList.remove('hidden');
    hideError();
    
    if (result.warning) {
        showMessage(result.warning, 'success');
    }
    
    document.getElementById('equationDisplay').textContent = result.equation;
    document.getElementById('r2Display').textContent = formatR2(result.r2);
    document.getElementById('fitTypeDisplay').textContent = result.fit_type === 'linear' ? '线性回归' : '指数拟合';
    document.getElementById('paramADisplay').textContent = formatParam(result.parameters.a);
    document.getElementById('paramBDisplay').textContent = formatParam(result.parameters.b);
    
    updateChart(result.x_data, result.y_data, result.fit_type, result.parameters);
    
    initManualAdjust(result.parameters, result.fit_type, result.x_data, result.y_data);
    
    currentFitResult = {
        ...result,
        csv_data: document.getElementById('csvInput').value
    };
}

async function performFit() {
    const csvData = document.getElementById('csvInput').value.trim();
    
    if (!csvData) {
        showError('请输入CSV数据');
        return;
    }
    
    hideError();
    setLoadingState(true);
    
    try {
        const response = await fetch('/api/fit', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                csv_data: csvData,
                fit_type: getFitType()
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            displayResults(result);
        } else {
            showError(result.error || '拟合失败');
        }
    } catch (error) {
        showError('网络错误，请稍后重试');
        console.error('Fit error:', error);
    } finally {
        setLoadingState(false);
    }
}

async function saveToHistory() {
    if (!currentFitResult) {
        showError('没有可保存的拟合结果');
        return;
    }
    
    try {
        const response = await fetch('/api/history', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(currentFitResult)
        });
        
        const result = await response.json();
        
        if (result.success) {
            showMessage('保存成功！', 'success');
            loadHistory();
        } else {
            if (result.is_duplicate) {
                showMessage(result.error || '该记录已存在', 'success');
            } else {
                showError(result.error || '保存失败');
            }
        }
    } catch (error) {
        showError('网络错误，请稍后重试');
        console.error('Save history error:', error);
    }
}

async function loadHistory() {
    try {
        const response = await fetch('/api/history');
        const result = await response.json();
        
        const historyList = document.getElementById('historyList');
        
        if (!result.success || result.history.length === 0) {
            allHistoryRecords = [];
            historyList.innerHTML = '<p class="text-gray-400 text-center py-8">暂无历史记录</p>';
            updateSelectedCount();
            return;
        }
        
        allHistoryRecords = result.history;
        renderHistoryList(allHistoryRecords);
        
    } catch (error) {
        console.error('Load history error:', error);
        document.getElementById('historyList').innerHTML = '<p class="text-red-400 text-center py-8">加载历史记录失败</p>';
    }
}

function renderHistoryList(records) {
    const historyList = document.getElementById('historyList');
    
    if (records.length === 0) {
        historyList.innerHTML = '<p class="text-gray-400 text-center py-8">暂无符合条件的记录</p>';
        updateSelectedCount();
        return;
    }
    
    historyList.innerHTML = records.map(record => `
        <div class="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow duration-200">
            <div class="flex justify-between items-start mb-2">
                <div class="flex items-start">
                    <input 
                        type="checkbox" 
                        class="history-checkbox mt-1 mr-3 rounded text-indigo-600"
                        value="${record.id}"
                        ${selectedHistoryIds.has(record.id) ? 'checked' : ''}
                        onchange="toggleHistorySelection('${record.id}', this.checked)"
                    >
                    <div>
                        <span class="inline-block px-2 py-1 text-xs font-medium rounded ${record.fit_type === 'linear' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'}">
                            ${record.fit_type_name}
                        </span>
                        <span class="ml-2 text-xs text-gray-500">${record.created_at}</span>
                    </div>
                </div>
                <button 
                    class="text-red-500 hover:text-red-700 p-1"
                    onclick="deleteHistory('${record.id}')"
                    title="删除记录"
                >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                    </svg>
                </button>
            </div>
            <p class="font-mono text-sm text-gray-700 mb-1">${record.equation}</p>
            <p class="text-sm text-gray-500">R² = <span class="font-semibold text-green-600">${formatR2(record.r2)}</span></p>
            <button 
                class="mt-3 w-full text-sm text-blue-600 hover:text-blue-800 border border-blue-200 rounded py-1 px-3 hover:bg-blue-50 transition-colors"
                onclick="loadHistoryRecord('${record.id}')"
            >
                加载此记录
            </button>
        </div>
    `).join('');
    
    updateSelectedCount();
}

function toggleHistorySelection(id, isChecked) {
    if (isChecked) {
        selectedHistoryIds.add(id);
    } else {
        selectedHistoryIds.delete(id);
    }
    updateSelectedCount();
    
    const selectAll = document.getElementById('selectAllHistory');
    const allCheckboxes = document.querySelectorAll('.history-checkbox');
    const checkedCount = document.querySelectorAll('.history-checkbox:checked').length;
    
    selectAll.checked = allCheckboxes.length > 0 && checkedCount === allCheckboxes.length;
}

function updateSelectedCount() {
    document.getElementById('selectedCount').textContent = `已选择: ${selectedHistoryIds.size} 条`;
}

function filterHistoryByDate() {
    const startDate = document.getElementById('filterStartDate').value;
    const endDate = document.getElementById('filterEndDate').value;
    
    if (!startDate || !endDate) {
        renderHistoryList(allHistoryRecords);
        return;
    }
    
    const filtered = allHistoryRecords.filter(record => {
        const recordDate = record.created_at.split(' ')[0];
        return recordDate >= startDate && recordDate <= endDate;
    });
    
    renderHistoryList(filtered);
}

async function loadHistoryRecord(recordId) {
    try {
        const response = await fetch('/api/history');
        const result = await response.json();
        
        if (result.success) {
            const record = result.history.find(r => r.id === recordId);
            if (record) {
                document.getElementById('csvInput').value = record.csv_data;
                
                const radios = document.querySelectorAll('input[name="fitType"]');
                radios.forEach(radio => {
                    radio.checked = radio.value === record.fit_type;
                });
                
                displayResults({
                    fit_type: record.fit_type,
                    equation: record.equation,
                    r2: record.r2,
                    parameters: record.parameters,
                    x_data: record.x_data,
                    y_data: record.y_data
                });
                
                currentFitResult = {
                    ...record,
                    csv_data: record.csv_data
                };
                
                window.scrollTo({ top: 0, behavior: 'smooth' });
                showMessage('已加载历史记录', 'success');
            }
        }
    } catch (error) {
        showError('加载历史记录失败');
        console.error('Load record error:', error);
    }
}

async function deleteHistory(recordId) {
    if (!confirm('确定要删除这条历史记录吗？')) {
        return;
    }
    
    try {
        const response = await fetch(`/api/history/${recordId}`, {
            method: 'DELETE'
        });
        
        const result = await response.json();
        
        if (result.success) {
            showMessage('删除成功', 'success');
            selectedHistoryIds.delete(recordId);
            loadHistory();
        } else {
            showError(result.error || '删除失败');
        }
    } catch (error) {
        showError('网络错误，请稍后重试');
        console.error('Delete history error:', error);
    }
}

async function exportPdfReport() {
    if (selectedHistoryIds.size === 0) {
        showError('请先选择要导出的历史记录');
        return;
    }
    
    const selectedRecords = allHistoryRecords.filter(r => selectedHistoryIds.has(r.id));
    
    if (selectedRecords.length === 0) {
        showError('没有找到选中的记录');
        return;
    }
    
    try {
        showMessage('正在生成 PDF 报告...', 'success');
        
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();
        
        doc.setFontSize(20);
        doc.setFont('helvetica', 'bold');
        doc.text('实验数据拟合报告', 105, 20, { align: 'center' });
        
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(`生成时间: ${new Date().toLocaleString('zh-CN')}`, 105, 30, { align: 'center' });
        doc.text(`共 ${selectedRecords.length} 条记录`, 105, 36, { align: 'center' });
        
        let yPosition = 50;
        
        for (let i = 0; i < selectedRecords.length; i++) {
            const record = selectedRecords[i];
            
            if (yPosition > 250) {
                doc.addPage();
                yPosition = 20;
            }
            
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text(`记录 ${i + 1}: ${record.fit_type_name}`, 20, yPosition);
            
            yPosition += 8;
            
            doc.setFontSize(10);
            doc.setFont('helvetica', 'normal');
            doc.text(`时间: ${record.created_at}`, 20, yPosition);
            
            yPosition += 6;
            doc.text(`拟合方程: ${record.equation}`, 20, yPosition);
            
            yPosition += 6;
            doc.text(`R² = ${formatR2(record.r2)}`, 20, yPosition);
            
            yPosition += 6;
            doc.text(`参数 a = ${formatParam(record.parameters.a)}, 参数 b = ${formatParam(record.parameters.b)}`, 20, yPosition);
            
            yPosition += 10;
            
            doc.setFontSize(9);
            doc.setFont('helvetica', 'bold');
            doc.text('原始数据:', 20, yPosition);
            
            yPosition += 6;
            
            doc.setFontSize(8);
            doc.setFont('helvetica', 'normal');
            
            const startX = 25;
            const colWidth = 35;
            
            doc.text('x', startX, yPosition);
            doc.text('y', startX + colWidth, yPosition);
            
            yPosition += 4;
            doc.setLineWidth(0.1);
            doc.line(20, yPosition, 190, yPosition);
            yPosition += 3;
            
            for (let j = 0; j < record.x_data.length && j < 10; j++) {
                const x = record.x_data[j];
                const y = record.y_data[j];
                
                doc.text(x.toFixed(4), startX, yPosition);
                doc.text(y.toFixed(4), startX + colWidth, yPosition);
                
                yPosition += 4;
            }
            
            if (record.x_data.length > 10) {
                doc.text(`... 还有 ${record.x_data.length - 10} 个数据点`, startX, yPosition);
                yPosition += 4;
            }
            
            yPosition += 10;
        }
        
        doc.save(`拟合报告_${formatDate(new Date())}.pdf`);
        
        showMessage('PDF 报告已生成并下载', 'success');
        
    } catch (error) {
        console.error('PDF export error:', error);
        showError('PDF 导出失败: ' + error.message);
    }
}
